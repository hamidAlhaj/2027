import { Controller, Get, Query } from "@nestjs/common";
import { CalendarService } from "./calendar.service";

@Controller("calendar")
export class CalendarController {
  constructor(private readonly calendarService: CalendarService) {}

  @Get()
  getEvents(@Query("from") from?: string, @Query("to") to?: string) {
    return this.calendarService.getEvents(from, to);
  }
}
