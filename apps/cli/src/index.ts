#!/usr/bin/env node
import { program } from 'commander';
import { intro, outro, text } from '@clack/prompts';
import { computeBlockHash } from '@waqf/core';
import { PrismaClient } from '@waqf/prisma';

const prisma = new PrismaClient();

program
  .name('waqf')
  .description('WAQF CHAIN CLI — Immutable ledger for nazhir')
  .version('0.1.0');

// INIT COMMAND
program
  .command('init')
  .description('Initialize nazhir configuration')
  .option('--org <name>', 'Organization name')
  .option('--slug <slug>', 'Organization slug')
  .action(async (options) => {
    intro('⚡ WAQF CHAIN Init');

    const orgName = options.org || await text({
      message: 'Nama lembaga nazhir?',
      placeholder: 'Yayasan Amal Produktif',
    });

    const orgSlug = options.slug || await text({
      message: 'Slug (untuk URL)?',
      placeholder: 'amal-produktif',
    });

    await prisma.nazhirConfig.create({
      data: {
        orgName: orgName as string,
        orgSlug: orgSlug as string,
        currency: 'IDR',
        timezone: 'Asia/Jakarta',
      },
    });

    outro('✅ Nazhir configured. Run `waqf record` to start.');
  });

// RECORD COMMAND
program
  .command('record')
  .description('Record a new ledger block')
  .requiredOption('--program <id>', 'Program ID')
  .requiredOption('--amount <number>', 'Amount')
  .option('--type <type>', 'Block type', 'INCOME')
  .option('--source <source>', 'Source/wakif name', 'Anonymous')
  .option('--desc <description>', 'Description')
  .action(async (options) => {
    const lastBlock = await prisma.ledgerBlock.findFirst({
      orderBy: { index: 'desc' },
    });

    const index = lastBlock ? lastBlock.index + 1 : 0;
    const prevHash = lastBlock ? lastBlock.hash : '0000000000000000000000000000000000000000000000000000000000000000';

    const data = {
      type: options.type,
      programId: options.program,
      amount: parseFloat(options.amount),
      currency: 'IDR',
      description: options.desc,
      source: options.source,
    } as any;

    const timestamp = new Date();
    const hash = computeBlockHash(index, prevHash, data, timestamp);

    const block = await prisma.ledgerBlock.create({
      data: {
        index,
        prevHash,
        data,
        hash,
        timestamp,
      },
    });

    console.log(`🔗 Block #${block.index} recorded`);
    console.log(`   Hash: ${block.hash}`);
    console.log(`   Prev: ${block.prevHash}`);
  });

// VERIFY COMMAND
program
  .command('verify')
  .description('Verify chain integrity')
  .action(async () => {
    const blocks = await prisma.ledgerBlock.findMany({
      orderBy: { index: 'asc' },
    });

    if (blocks.length === 0) {
      console.log('⚠️  No blocks found');
      return;
    }

    console.log(`🔍 Verifying ${blocks.length} blocks...`);

    let valid = true;
    for (let i = 1; i < blocks.length; i++) {
      const current = blocks[i];
      const previous = blocks[i - 1];

      if (current.prevHash !== previous.hash) {
        console.log(`❌ Chain broken at #${current.index}`);
        console.log(`   Expected prevHash: ${previous.hash}`);
        console.log(`   Actual prevHash:   ${current.prevHash}`);
        valid = false;
        break;
      }
    }

    if (valid) {
      console.log(`✅ Chain valid. ${blocks.length} blocks verified.`);
    }
  });

program.parse();
