import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import { installProcessGuards } from './process-guards';

function guarded() {
  const proc = new EventEmitter();
  const log = vi.fn();
  installProcessGuards(proc as unknown as NodeJS.Process, log);
  return { proc, log };
}

describe('Процесс унахгүй, нууц мэдээлэл лог руу орохгүй', () => {
  it('unhandledRejection-ийг бүртгээд процессыг зогсоохгүй, токен логлохгүй', () => {
    const { proc, log } = guarded();
    const exit = vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);
    const err = Object.assign(new Error('Bearer secret-token owner@example.com'), { code: 'ECONNRESET' });
    expect(() => proc.emit('unhandledRejection', err)).not.toThrow();
    expect(exit).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith('[process] unhandled rejection', 'Error ECONNRESET');
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/secret-token|owner@example\.com/);
    exit.mockRestore();
  });

  it('uncaughtException-ийг бүртгэнэ, мессежийг нь бичихгүй', () => {
    const { proc, log } = guarded();
    proc.emit('uncaughtException', new TypeError('patient Бат 99112233'));
    expect(log).toHaveBeenCalledWith('[process] uncaught exception', 'TypeError');
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/99112233|Бат/);
  });
});
