import { describe, it, expect } from 'vitest';
import { buildBlockDataFromOptions, createCliProgram } from './program.js';

describe('@waqf/cli', () => {
  it('registers all expected commands', () => {
    const cli = createCliProgram();
    const names = cli.commands.map((c) => c.name());
    expect(names).toEqual(
      expect.arrayContaining([
        'init',
        'program',
        'asset',
        'record',
        'verify',
        'anchor',
        'lpj',
        'status',
      ])
    );

    const progSub = cli.commands
      .find((c) => c.name() === 'program')
      ?.commands.map((c) => c.name());
    expect(progSub).toEqual(expect.arrayContaining(['create', 'list']));

    const assetSub = cli.commands
      .find((c) => c.name() === 'asset')
      ?.commands.map((c) => c.name());
    expect(assetSub).toEqual(expect.arrayContaining(['add', 'list']));
  });

  it('parses CLI record options into compliant BlockData', () => {
    const blockData = buildBlockDataFromOptions('prog-123', {
      program: 'wakaf-agro',
      amount: '10000000',
      type: 'INCOME',
      fundAccount: 'WAKAF_ABADI',
      wakif: 'H. Yusuf',
      aiw: 'AIW-2026-01',
      akad: 'WAKAF_UANG_ABADI',
      gross: '10000000',
      mdrFee: '50000',
      subsidy: '50000',
    });

    expect(blockData.programId).toBe('prog-123');
    expect(blockData.amount).toBe(10_000_000);
    expect(blockData.ikrar?.wakifName).toBe('H. Yusuf');
    expect(blockData.ikrar?.aiwNumber).toBe('AIW-2026-01');
    expect(blockData.mdrIntegrity?.netPrincipalAmount).toBe(10_000_000);
    expect(blockData.mdrIntegrity?.subsidyAmount).toBe(50_000);
  });

  it('rejects non-numeric amount', () => {
    expect(() =>
      buildBlockDataFromOptions('prog-123', {
        program: 'prog-123',
        amount: 'not-a-number',
        type: 'INCOME',
      })
    ).toThrow(/tidak valid/);
  });
});
