import { Inject, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, Repository } from 'typeorm';
import {
  appError,
  assertAdmin,
  type Actor,
  type HolidayDto,
  type HolidayInput,
  type HolidayListQuery,
  type IdRef,
} from '@remcheck/contracts';
import { CLOCK, isDuplicateKey, wibDate, type Clock } from '@remcheck/common';
import { Holiday } from '../entities.js';
import { expandHolidays, storedDate } from './holiday-calendar.js';

/** An annual holiday is shown on its date in `year`; a one-off keeps its own. */
const toDto = ({ id, date, name, annual }: Holiday, year: string): HolidayDto => ({
  id,
  date: annual ? `${year}${date.slice(4)}` : date,
  name,
  annual,
});

@Injectable()
export class HolidaysService {
  constructor(
    @InjectRepository(Holiday) private readonly holidays: Repository<Holiday>,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async list({ year }: HolidayListQuery): Promise<HolidayDto[]> {
    const y = String(year ?? wibDate(this.clock()).slice(0, 4));
    const from = `${y}-01-01`;
    const to = `${y}-12-31`;
    const rows = await this.rulesBetween(from, to);
    // Annual 29 February has no date in a common year.
    const dates = expandHolidays(rows, from, to);
    return rows
      .map((row) => toDto(row, y))
      .filter((dto) => dates.has(dto.date))
      .sort((a, b) => a.date.localeCompare(b.date) || Number(a.annual) - Number(b.annual));
  }

  async create(actor: Actor, input: HolidayInput): Promise<HolidayDto> {
    assertAdmin(actor, 'manage holidays');
    return this.save(this.holidays.create(), input);
  }

  async update(actor: Actor, { id, ...input }: IdRef & HolidayInput): Promise<HolidayDto> {
    assertAdmin(actor, 'manage holidays');
    const holiday = await this.holidays.findOneBy({ id });
    if (!holiday) throw appError('NOT_FOUND', 404, 'Holiday not found');
    return this.save(holiday, input);
  }

  async remove(actor: Actor, { id }: IdRef): Promise<void> {
    assertAdmin(actor, 'manage holidays');
    const { affected } = await this.holidays.delete({ id });
    if (!affected) throw appError('NOT_FOUND', 404, 'Holiday not found');
  }

  /**
   * Holiday names by date, for an inclusive range. Where a one-off and an annual holiday
   * share a date, the one-off names it: it is the more specific of the two.
   */
  async namesBetween(from: string, to: string): Promise<Map<string, string>> {
    const rows = await this.rulesBetween(from, to);
    const annualFirst = [...rows].sort((a, b) => Number(b.annual) - Number(a.annual));
    return expandHolidays(annualFirst, from, to);
  }

  /** The subset of `dates` that are holidays. */
  async holidayDates(dates: string[]): Promise<Set<string>> {
    if (dates.length === 0) return new Set();
    const sorted = [...dates].sort();
    const names = await this.namesBetween(sorted[0], sorted[sorted.length - 1]);
    return new Set(dates.filter((date) => names.has(date)));
  }

  /** One-off holidays in the range, and every annual one. */
  private rulesBetween(from: string, to: string): Promise<Holiday[]> {
    return this.holidays.find({
      where: [{ annual: false, date: Between(from, to) }, { annual: true }],
    });
  }

  private async save(
    holiday: Holiday,
    { date, name, annual = false }: HolidayInput,
  ): Promise<HolidayDto> {
    Object.assign(holiday, { date: storedDate(date, annual), name: name.trim(), annual });
    try {
      return toDto(await this.holidays.save(holiday), date.slice(0, 4));
    } catch (err) {
      if (isDuplicateKey(err)) {
        throw appError(
          'CONFLICT',
          409,
          annual
            ? 'That day and month is already an annual holiday'
            : 'That date is already a holiday',
        );
      }
      throw err;
    }
  }
}
