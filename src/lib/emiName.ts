/** What a loan's monthly payment is called: "Car loan EMI", and "Laptop EMI" as it is when the loan is named that. */
export function emiName(loanName: string): string {
  const name = loanName.trim();
  return /\bemi$/i.test(name) ? name : `${name} EMI`;
}
