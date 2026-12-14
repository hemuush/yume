// Used both on startup and when restoring legacy categories.
export const FLAG_SYSTEM_CATEGORIES_SQL = `UPDATE categories SET is_system = 1 WHERE is_system = 0 AND parent_id IS NULL AND (
       (name = 'Loan EMI' AND kind = 'expense') OR
       (name = 'Loan Repayment' AND kind = 'income') OR
       (name = 'Fees & Charges' AND kind = 'expense') OR
       (name = 'Friends & Family')
     )`;
