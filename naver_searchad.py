"""Read-only NAVER Search Ads keyword tool. Never print credentials or raw errors."""
import base64
import hashlib
import hmac
import json
import os
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

PATH = "/keywordstool"
BASE = "https://api.searchad.naver.com"
SECRET_NAMES = ("NAVER_AD_API_KEY", "NAVER_AD_SECRET_KEY", "NAVER_AD_CUSTOMER_ID")


def signature(timestamp, secret):
    message = f"{timestamp}.GET.{PATH}".encode("utf-8")
    return base64.b64encode(hmac.new(secret.encode("utf-8"), message, hashlib.sha256).digest()).decode("ascii")


def lookup(keyword, api_key, secret_key, customer_id):
    keyword = keyword.strip().replace(" ", "")
    if not keyword or len(keyword) > 50 or "," in keyword:
        raise ValueError("검색어를 하나 입력하세요 (쉼표 제외, 최대 50자).")
    if not all((api_key, secret_key, customer_id)):
        raise RuntimeError("검색광고 인증키 3개가 필요합니다.")
    ts = str(int(time.time() * 1000))
    query = urlencode({"hintKeywords": keyword, "showDetail": 1})
    req = Request(BASE + PATH + "?" + query, headers={
        "X-Timestamp": ts, "X-API-KEY": api_key,
        "X-Customer": customer_id, "X-Signature": signature(ts, secret_key),
        "Accept": "application/json",
    }, method="GET")
    try:
        with urlopen(req, timeout=15) as response:
            payload = json.load(response)
    except HTTPError as exc:
        raise RuntimeError(f"네이버 검색광고 HTTP {exc.code}") from None
    except (URLError, TimeoutError, OSError, ValueError):
        raise RuntimeError("네이버 검색광고 요청 또는 응답 처리 실패") from None
    if not isinstance(payload, dict) or not isinstance(payload.get("keywordList"), list):
        raise RuntimeError("검색광고 응답 형식 확인 필요")
    rows = []
    for item in payload["keywordList"]:
        if isinstance(item, dict) and isinstance(item.get("relKeyword"), str):
            rows.append({"키워드": item["relKeyword"],
                         "월간 PC 검색수": item.get("monthlyPcQcCnt"),
                         "월간 모바일 검색수": item.get("monthlyMobileQcCnt"),
                         "광고 경쟁 정도": item.get("compIdx")})
    return rows


def smoke():
    try:
        rows = lookup("경제", *(os.getenv(name, "") for name in SECRET_NAMES))
    except (RuntimeError, ValueError) as exc:
        print(str(exc))
        return 1
    if not rows:
        print("응답 성공, 키워드 결과 없음 — 확인 필요")
        return 1
    print("네이버 검색광고 읽기 전용 연결 테스트 성공")
    return 0


if __name__ == "__main__":
    raise SystemExit(smoke())
