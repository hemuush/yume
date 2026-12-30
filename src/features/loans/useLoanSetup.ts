import { useFieldError } from '@/hooks/useFieldError';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createLoan } from '@/db/loans';
import { listAccounts, listCategories } from '@/db/ledger';
import { listPeople, type PersonWithBalance } from '@/db/people';
import { useSaveOnce } from '@/hooks/useSaveOnce';
import { defaultCurrencyAccountsOf, spendableAccountsOf } from '@/lib/account';
import { addMonthsToIsoDate, toLocalIsoDate } from '@/lib/date';
import { errorMessage } from '@/lib/errorMessage';
import { calculateEmi } from '@/lib/loan';
import { rateProblem, tenureProblem } from '@/lib/loanLimits';
import { toWholeMinor } from '@/lib/money';
import type { Account, Category, LoanDirection, LoanRateType } from '@/types';
import {
  buildLoanInput,
  emisDueBy,
  problemWithLoanBasics,
  type LoanSetupForm,
  loanField,
  type LoanField,
} from './loanSetup';

/**
 * Everything the Loan setup sheet holds: what is typed and picked, the accounts and people it offers, the EMI worked out
 * from it, and the two steps. The fields keep what was typed until the loan is saved, even if the sheet is closed.
 */
export function useLoanSetup(visible: boolean, onCreated: () => void) {
  // Recomputed whenever the modal opens, not frozen at mount: the parent tab stays alive all session, so a
  // `useMemo(..., [])` would default new-loan dates to yesterday for anyone adding a loan after midnight.
  const [direction, setDirection] = useState<LoanDirection>('borrowed');
  const [counterparty, setCounterparty] = useState('');
  const [principal, setPrincipal] = useState('');
  const [rate, setRate] = useState('');
  const [rateType, setRateType] = useState<LoanRateType>('fixed');
  const [tenure, setTenure] = useState('');
  const [tenureCustom, setTenureCustom] = useState(false);
  // Optional, borrowed loans only: without it a home loan reads as pure debt in Tracked Balance/Net Worth
  // with nothing offsetting it, though it financed something worth as much or more.
  const [trackAsset, setTrackAsset] = useState(false);
  const [assetLabel, setAssetLabel] = useState('');
  const [assetValue, setAssetValue] = useState('');
  const [loanTiming, setLoanTiming] = useState<'new' | 'existing'>('new');
  const [alreadyPaid, setAlreadyPaid] = useState('0');
  const [startDate, setStartDate] = useState(() => toLocalIsoDate(new Date()));
  const startDateTouched = useRef(false);
  // The EMIs-paid count follows the start date (months gone by, never past the tenure) until it is set by hand.
  const paidTouched = useRef(false);
  // First EMI due date, separate from the disbursement date (lenders often leave a gap). Defaults to one
  // month after disbursement and follows it until the user edits it.
  const [emiTouched, setEmiTouched] = useState(false);
  const [emiStartDate, setEmiStartDate] = useState(() => addMonthsToIsoDate(toLocalIsoDate(new Date()), 1));
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [people, setPeople] = useState<PersonWithBalance[]>([]);
  const [personId, setPersonId] = useState<string | null>(null);
  const [disbAccountId, setDisbAccountId] = useState<string | null>(null);
  const [repayAccountId, setRepayAccountId] = useState<string | null>(null);
  const [disbCategoryId, setDisbCategoryId] = useState<string | null>(null);
  const [disbFee, setDisbFee] = useState('');
  const [feeCategoryId, setFeeCategoryId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Two steps, not one long form: step 1 is what the loan is (amount, rate, tenure), step 2 how it started
  // (date, then a yes/no about recording a transaction), so fee / paid-count fields show only when relevant.
  const [wizardStep, setWizardStep] = useState<1 | 2>(1);
  useEffect(() => {
    if (visible) {
      setWizardStep(1);
      setError(null);
      const now = new Date();
      if (!startDateTouched.current) setStartDate(toLocalIsoDate(now));
    }
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    let live = true;
    void (async () => {
      try {
        const [accs, cats, ppl] = await Promise.all([listAccounts(), listCategories(), listPeople()]);
        if (!live) return;
        const eligible = defaultCurrencyAccountsOf(accs);
        setAccounts(eligible);
        setCategories(cats);
        setPeople(ppl);
        // Never a savings account: the disbursement and EMIs are income and spending, which it can't take.
        // A draft kept from an earlier opening may point at an account or person that has gone since.
        const spendable = spendableAccountsOf(eligible);
        const stillOffered = (prev: string | null) =>
          spendable.some((a) => a.id === prev) ? prev : (spendable[0]?.id ?? null);
        setDisbAccountId(stillOffered);
        setRepayAccountId(stillOffered);
        setPersonId((prev) => (ppl.some((p) => p.id === prev) ? prev : null));
      } catch (e) {
        // Guarded: a failure here would leave accounts/categories empty, so submit() would reject with the
        // confusing "Pick an account and category" instead of the real error.
        if (live) setError(errorMessage(e));
      }
    })();
    return () => {
      live = false;
    };
  }, [visible]);

  // Keeps the EMI-start default following the disbursement date until the
  // user deliberately edits the EMI date field itself.
  useEffect(() => {
    if (!emiTouched) setEmiStartDate(addMonthsToIsoDate(startDate, 1));
  }, [startDate, emiTouched]);

  const principalMinor = toWholeMinor(Number(principal || '0'));
  const rateBp = Math.round(Number(rate || '0') * 100);
  const tenureMonths = parseInt(tenure || '0', 10);
  const alreadyPaidCount = parseInt(alreadyPaid || '0', 10);

  useEffect(() => {
    if (loanTiming !== 'existing' || paidTouched.current) return;
    const gone = emisDueBy(startDate, toLocalIsoDate(new Date()));
    setAlreadyPaid(String(tenureMonths > 0 ? Math.min(gone, tenureMonths) : gone));
  }, [loanTiming, startDate, tenureMonths]);

  const disbursementCategories = useMemo(
    () => categories.filter((c) => c.kind === (direction === 'borrowed' ? 'income' : 'expense')),
    [categories, direction]
  );
  // The fee transaction is always an expense, whatever the direction: a borrowed loan's disbCategoryId is
  // an INCOME category, so it can't tag the fee (an expense would carry an income-kind category).
  const feeCategories = useMemo(() => categories.filter((c) => c.kind === 'expense'), [categories]);
  // Disbursement and EMI money move as real income/expense transactions (createTransaction / payInstallment
  // in src/db/loans.ts), which reject a savings account, so it isn't offered here either.
  const spendableAccounts = useMemo(() => spendableAccountsOf(accounts), [accounts]);

  // Loan disbursement and processing fee aren't a real spending/earning choice, so no category picker (it
  // would list Salary, Groceries, Fuel...); they're auto-tagged with the best-matching seeded category.
  useEffect(() => {
    if (!disbursementCategories.length) return;
    setDisbCategoryId((prev) =>
      prev && disbursementCategories.some((c) => c.id === prev)
        ? prev
        : // The built-in category for each side: money borrowed comes in as Loan Repayment (income); money
          // lent goes out as Friends & Family (expense), not whichever expense category sorts first.
          (disbursementCategories.find(
            (c) => c.isSystem && c.name === (direction === 'borrowed' ? 'Loan Repayment' : 'Friends & Family')
          )?.id ??
          disbursementCategories.find((c) => c.name === 'Miscellaneous')?.id ??
          disbursementCategories[0].id)
    );
  }, [disbursementCategories, direction]);

  useEffect(() => {
    if (!feeCategories.length) return;
    setFeeCategoryId((prev) =>
      prev && feeCategories.some((c) => c.id === prev)
        ? prev
        : (feeCategories.find((c) => c.name === 'Fees & Charges')?.id ?? feeCategories[0].id)
    );
  }, [feeCategories]);

  const previewEmi = useMemo(() => {
    if (principalMinor <= 0 || tenureMonths <= 0 || rateProblem(rateBp) || tenureProblem(tenureMonths))
      return 0;
    return calculateEmi(principalMinor, rateBp, tenureMonths);
  }, [principalMinor, rateBp, tenureMonths]);

  const problem = useFieldError<LoanField>(error, setError);
  /** Says it under the field it is about; beside the button when it is about several. */
  const say = (message: string) => {
    const field = loanField(message);
    if (field) problem.fail(field, message);
    else setError(message);
  };

  const reset = () => {
    setDirection('borrowed');
    setError(null);
    setCounterparty('');
    setPrincipal('');
    setRate('');
    setRateType('fixed');
    setTenure('');
    setTenureCustom(false);
    setTrackAsset(false);
    setAssetLabel('');
    setAssetValue('');
    setLoanTiming('new');
    setAlreadyPaid('0');
    startDateTouched.current = false;
    paidTouched.current = false;
    const now = toLocalIsoDate(new Date());
    setStartDate(now);
    setEmiTouched(false);
    setEmiStartDate(addMonthsToIsoDate(now, 1));
    setPersonId(null);
    setDisbCategoryId(null);
    setDisbFee('');
    setFeeCategoryId(null);
    setWizardStep(1);
  };

  const form: LoanSetupForm = {
    direction,
    counterparty,
    principalMinor,
    rateBp,
    tenureMonths,
    rateType,
    personId,
    loanTiming,
    startDate,
    emiStartDate,
    emiDatePicked: emiTouched,
    alreadyPaidCount,
    disbAccountId,
    disbCategoryId,
    disbFee,
    feeCategoryId,
    repayAccountId,
    trackAsset,
    assetLabel,
    assetValue,
  };

  const nextStep = () => {
    setError(null);
    // A blank rate is not 0%: an interest-free loan has to be typed as 0.
    const wrong = rate.trim()
      ? problemWithLoanBasics(form)
      : 'Enter the interest rate, or 0 if there is none';
    if (wrong) {
      say(wrong);
      return;
    }
    setWizardStep(2);
  };

  const submit = async () => {
    setError(null);
    const built = buildLoanInput(form, toLocalIsoDate(new Date()));
    if ('error' in built) {
      say(built.error);
      return;
    }
    setSaving(true);
    try {
      await createLoan(built.input);
      reset();
      onCreated();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };
  const submitOnce = useSaveOnce(submit);

  /** A start date chosen by hand; until then it follows the day the sheet opens. */
  const pickStartDate = (iso: string) => {
    startDateTouched.current = true;
    setStartDate(iso);
  };
  /** A first EMI date chosen by hand; until then it stays a month after the start. */
  const pickEmiDate = (iso: string) => {
    setEmiTouched(true);
    setEmiStartDate(iso);
  };
  const pickPaidCount = (count: number) => {
    paidTouched.current = true;
    setAlreadyPaid(String(count));
  };
  const pickDirection = (next: LoanDirection) => {
    setDirection(next);
    if (next === 'lent') setTrackAsset(false); // asset tracking only makes sense for a borrowed loan
  };
  const typeCounterparty = (text: string) => {
    setCounterparty(text);
    // A person stays linked only while their name is what is written.
    if (personId && people.find((x) => x.id === personId)?.name !== text) setPersonId(null);
  };
  const pickPerson = (person: PersonWithBalance) => {
    setPersonId(person.id);
    setCounterparty(person.name);
  };
  const pickTenure = (years: number) => {
    setTenureCustom(false);
    setTenure(String(years * 12));
  };

  return {
    step: wizardStep,
    direction,
    counterparty,
    principal,
    principalMinor,
    rate,
    rateType,
    tenure,
    tenureMonths,
    tenureCustom,
    previewEmi,
    people,
    personId,
    trackAsset,
    assetLabel,
    assetValue,
    loanTiming,
    startDate,
    emiStartDate,
    paidCount: Number.isFinite(alreadyPaidCount) ? alreadyPaidCount : 0,
    accounts: spendableAccounts,
    disbAccountId,
    repayAccountId,
    disbFee,
    saving,
    /** What is said beside the button; `errorAt` has what is said under a field. */
    error: problem.rest,
    errorAt: problem.at,
    pickDirection,
    typeCounterparty,
    pickPerson,
    setPrincipal,
    setRate,
    setRateType,
    pickTenure,
    customTenure: () => setTenureCustom(true),
    setTenure,
    setTrackAsset,
    setAssetLabel,
    setAssetValue,
    setLoanTiming,
    pickStartDate,
    pickEmiDate,
    pickPaidCount,
    setDisbAccountId,
    setRepayAccountId,
    setDisbFee,
    next: nextStep,
    back: () => {
      setError(null);
      setWizardStep(1);
    },
    submit: submitOnce,
  };
}

export type LoanSetup = ReturnType<typeof useLoanSetup>;
