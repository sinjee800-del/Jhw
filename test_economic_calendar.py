import unittest
from datetime import datetime, timezone
from economic_calendar import parse, event_time

class CalendarTests(unittest.TestCase):
    def test_timezones(self):
        self.assertEqual(event_time('DTSTART;TZID=America/New_York','20261215T083000').astimezone(timezone.utc).hour,13)
        self.assertEqual(event_time('DTSTART;TZID=America/New_York','20260715T083000').astimezone(timezone.utc).hour,12)
        self.assertIsNone(event_time('DTSTART','20261215T083000'))
        self.assertIsNone(event_time('DTSTART;VALUE=DATE','20261215'))
    def test_events(self):
        t=datetime(2026,12,13,tzinfo=timezone.utc)
        raw=b'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nDTSTART;TZID=America/New_York:20261215T083000\r\nSUMMARY:Test CPI\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nDTSTART:20261215T133000Z\r\nSUMMARY:Test CPI\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nDTSTART:20261215T133000Z\r\nSUMMARY:Cancelled\r\nSTATUS:CANCELLED\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nDTSTART:20261101T000000Z\r\nSUMMARY:Old\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nDTSTART:20261215T083000\r\nSUMMARY:Unknown zone\r\nEND:VEVENT\r\nEND:VCALENDAR'
        rows,skipped=parse(raw,t)
        self.assertEqual(len(rows),1)
        self.assertEqual(rows[0]['start'],'2026-12-15T22:30:00+09:00')
        self.assertEqual(skipped,1)
    def test_invalid(self):
        with self.assertRaises(ValueError): parse(b'<html>',datetime.now(timezone.utc))
if __name__=='__main__': unittest.main()
