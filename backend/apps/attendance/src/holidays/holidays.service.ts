import { Inject, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, In, Repository } from 'typeorm';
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

const toDto = ({ id, date, name }: Holiday): HolidayDto => ({ id, date, name });

@Injectable()
export class HolidaysService {
  constructor(
    @InjectRepository(Holiday) private readonly holidays: Repository<Holiday>,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async list({ year }: HolidayListQuery): Promise<HolidayDto[]> {
    const y = year ?? Number(wibDate(this.clock()).slice(0, 4));
    const rows = await this.holidays.find({
      where: { date: Between(`${y}-01-01`, `${y}-12-31`) },
      order: { date: 'ASC' },
    });
    return rows.map(toDto);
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

  /** Holiday names by date, for an inclusive range. */
  async namesBetween(from: string, to: string): Promise<Map<string, string>> {
    const rows = await this.holidays.findBy({ date: Between(from, to) });
    return new Map(rows.map((h) => [h.date, h.name]));
  }

  /** The subset of `dates` that are holidays. */
  async holidayDates(dates: string[]): Promise<Set<string>> {
    if (dates.length === 0) return new Set();
    const rows = await this.holidays.findBy({ date: In(dates) });
    return new Set(rows.map((h) => h.date));
  }

  private async save(holiday: Holiday, { date, name }: HolidayInput): Promise<HolidayDto> {
    Object.assign(holiday, { date, name: name.trim() });
    try {
      return toDto(await this.holidays.save(holiday));
    } catch (err) {
      if (isDuplicateKey(err)) throw appError('CONFLICT', 409, 'That date is already a holiday');
      throw err;
    }
  }
}
