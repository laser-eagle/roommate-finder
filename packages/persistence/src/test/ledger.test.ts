import { errorCode } from './errors.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { postgresFixture, uuid } from './helpers.js';

test('household shares balance at commit and retain historical amounts', { timeout:30000 }, async () => {
  const { db, insert, close } = await postgresFixture();
  try {
    const home = await insert('households.household',{status:'planning'});
    const member = await insert('households.household_member',{household_id:home.household_id,status:'active'});
    const other = await insert('households.household_member',{household_id:home.household_id,status:'active'});
    await assert.rejects(insert('households.shared_expense',{household_id:home.household_id,payer_member_id:member.member_id,amount_minor:150,status:'posted'}), e => errorCode(e) ==='23514');
    await db.exec('BEGIN');
    const expense = await insert('households.shared_expense',{household_id:home.household_id,payer_member_id:member.member_id,amount_minor:150,status:'posted'});
    await insert('households.expense_share',{expense_id:expense.expense_id,household_id:home.household_id,member_id:member.member_id,share_minor:100});
    await insert('households.expense_share',{expense_id:expense.expense_id,household_id:home.household_id,member_id:other.member_id,share_minor:50});
    await db.exec('COMMIT');
    await assert.rejects(db.query<Record<string, any>>('UPDATE households.expense_share SET share_minor=75 WHERE expense_id=$1',[expense.expense_id]), e => errorCode(e) ==='23514');
    await assert.rejects(insert('households.reimbursement',{household_id:home.household_id,from_member_id:member.member_id,to_member_id:member.member_id}), e => errorCode(e) ==='23514');
    await assert.rejects(insert('households.reimbursement',{household_id:home.household_id,from_member_id:member.member_id,to_member_id:other.member_id,currency:'EUR'}), e => errorCode(e) ==='23503');
  } finally { await close(); }
});

test('rent allocations, refunds, and reversals stay within the lease and available balances', { timeout:30000 }, async () => {
  const { db, insert, close } = await postgresFixture();
  try {
    const lease = await insert('rentals.lease_agreement',{ends_on:'2027-11-19'});
    const tenant = await insert('rentals.lease_party',{lease_id:lease.lease_id,party_role:'tenant'});
    const landlord = await insert('rentals.lease_party',{lease_id:lease.lease_id,party_role:'landlord'});
    const charge = await insert('rentals.charge',{lease_id:lease.lease_id,liable_party_id:tenant.party_id,amount_minor:1000});
    const payment = await insert('rentals.payment_record',{lease_id:lease.lease_id,recipient_party_id:landlord.party_id,amount_minor:1000});
    const context = {payment_id:payment.payment_id,charge_id:charge.charge_id,lease_id:lease.lease_id,currency:'USD'};
    const first = await insert('rentals.payment_allocation',{...context,amount_minor:600});
    await insert('rentals.payment_allocation',{...context,amount_minor:400});
    await assert.rejects(insert('rentals.payment_allocation',{...context,amount_minor:1}),e => errorCode(e) ==='23514');
    await assert.rejects(insert('rentals.payment_allocation',{...context,lease_id:uuid(),amount_minor:1}),e => errorCode(e) ==='23503');
    await assert.rejects(insert('rentals.payment_adjustment',{payment_id:payment.payment_id,adjustment_type:'refund',amount_minor:100}),e => errorCode(e) ==='23514');
    await db.exec('BEGIN');
    const refund = await insert('rentals.payment_adjustment',{payment_id:payment.payment_id,adjustment_type:'refund',amount_minor:100});
    await insert('rentals.payment_allocation',{...context,amount_minor:-100,adjustment_id:refund.adjustment_id,reverses_allocation_id:first.allocation_id});
    await db.exec('COMMIT');
    await db.exec('BEGIN');
    const excessive = await insert('rentals.payment_adjustment',{payment_id:payment.payment_id,adjustment_type:'refund',amount_minor:700});
    await insert('rentals.payment_allocation',{...context,amount_minor:-700,adjustment_id:excessive.adjustment_id,reverses_allocation_id:first.allocation_id});
    await assert.rejects(db.exec('COMMIT'),e => errorCode(e) ==='23514');
    await db.exec('ROLLBACK');
    const extraPayment = await insert('rentals.payment_record',{lease_id:lease.lease_id,recipient_party_id:landlord.party_id,amount_minor:500});
    await assert.rejects(insert('rentals.payment_allocation',{...context,payment_id:extraPayment.payment_id,amount_minor:200}),e => errorCode(e) ==='23514');
    await assert.rejects(db.query<Record<string, any>>('UPDATE rentals.payment_record SET amount_minor=2000 WHERE payment_id=$1',[payment.payment_id]),e => errorCode(e) ==='23514');
    const total = (await db.query<Record<string, any>>('SELECT sum(amount_minor) AS total FROM rentals.payment_allocation WHERE payment_id=$1',[payment.payment_id])).rows[0].total;
    assert.equal(Number(total),900);
  } finally { await close(); }
});
