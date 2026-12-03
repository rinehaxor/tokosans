const form = document.querySelector<HTMLFormElement>('#invoice-form')!;
const items = document.querySelector<HTMLDivElement>('#invoice-items')!;
const previewItems = document.querySelector<HTMLTableSectionElement>('#preview-items')!;
const itemTemplate = document.querySelector<HTMLTemplateElement>('#item-editor-template')!;
const newButton = document.querySelector<HTMLButtonElement>('#new-invoice')!;
const printButton = document.querySelector<HTMLButtonElement>('#print-invoice')!;

const rupiah = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
});
const invoiceDate = new Intl.DateTimeFormat('id-ID', {
  dateStyle: 'medium',
  timeZone: 'UTC',
});
const jakartaDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jakarta',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
let hasChanges = false;

function input(name: string) {
  return form.elements.namedItem(name) as HTMLInputElement | HTMLTextAreaElement;
}

function showPreview(name: string, value: string, optional = false) {
  const field = document.querySelector<HTMLElement>(`[data-preview="${name}"]`)!;
  field.textContent = value || '—';
  if (optional) {
    const section = document.querySelector<HTMLElement>(`[data-optional="${name}"]`) ?? field;
    section.hidden = !value;
  }
}

function renderInvoice() {
  for (const name of ['invoiceNumber', 'customer']) {
    showPreview(name, input(name).value.trim());
  }
  for (const name of ['customerEmail', 'customerAddress', 'payment', 'notes']) {
    showPreview(name, input(name).value.trim(), true);
  }
  for (const name of ['issuedOn', 'dueOn']) {
    const date = (input(name) as HTMLInputElement).valueAsDate;
    showPreview(name, date ? invoiceDate.format(date) : '', name === 'dueOn');
  }
  (input('dueOn') as HTMLInputElement).min = input('issuedOn').value;

  let total = 0n;
  const rows = document.createDocumentFragment();
  for (const editor of items.querySelectorAll('.item-editor')) {
    const description = editor.querySelector<HTMLInputElement>('[data-item="description"]')!.value.trim();
    const quantityInput = editor.querySelector<HTMLInputElement>('[data-item="quantity"]')!;
    const priceInput = editor.querySelector<HTMLInputElement>('[data-item="price"]')!;
    const quantity = quantityInput.validity.valid ? quantityInput.valueAsNumber : 0;
    const price = priceInput.validity.valid ? priceInput.valueAsNumber : 0;
    const amount = BigInt(price) * BigInt(quantity);
    total += amount;

    const row = rows.appendChild(document.createElement('tr'));
    row.insertCell().textContent = description || '—';
    row.insertCell().textContent = quantity ? String(quantity) : '—';
    row.insertCell().textContent = rupiah.format(price);
    row.insertCell().textContent = rupiah.format(amount);
  }
  previewItems.replaceChildren(rows);
  showPreview('total', rupiah.format(total));

  const onlyItem = items.childElementCount === 1;
  for (const button of items.querySelectorAll<HTMLButtonElement>('.remove-item')) {
    button.disabled = onlyItem;
  }
}

function addItem(focus = false) {
  const row = itemTemplate.content.firstElementChild!.cloneNode(true) as HTMLElement;
  items.append(row);
  if (focus) row.querySelector('input')?.focus();
}

function newInvoice() {
  form.reset();
  const parts = jakartaDate.formatToParts(new Date());
  const today = ['year', 'month', 'day'].map(type => parts.find(part => part.type === type)!.value).join('-');
  const randomNumber = crypto.getRandomValues(new Uint32Array(1))[0];
  const suffix = randomNumber.toString(16).padStart(8, '0').toUpperCase();
  input('issuedOn').value = today;
  input('invoiceNumber').value = `INV-${today.replaceAll('-', '')}-${suffix}`;
  items.replaceChildren();
  addItem();
  hasChanges = false;
  renderInvoice();
}

form.addEventListener('input', () => {
  hasChanges = true;
  renderInvoice();
});

form.addEventListener('submit', event => {
  event.preventDefault();
  renderInvoice();
  const originalTitle = document.title;
  document.title = `TokoSans - ${input('invoiceNumber').value.trim()}`;
  window.addEventListener('afterprint', () => { document.title = originalTitle; }, { once: true });
  window.print();
});

document.querySelector('#add-item')!.addEventListener('click', () => {
  addItem(true);
  hasChanges = true;
  renderInvoice();
});

items.addEventListener('click', event => {
  if (!(event.target instanceof Element)) return;
  const button = event.target.closest('.remove-item');
  if (!button || items.childElementCount <= 1) return;
  const row = button.closest('.item-editor')!;
  const nextRow = row.nextElementSibling ?? row.previousElementSibling;
  row.remove();
  nextRow?.querySelector('input')?.focus();
  hasChanges = true;
  renderInvoice();
});

newButton.addEventListener('click', () => {
  if (hasChanges && !window.confirm('Mulai invoice baru dan hapus isian saat ini?')) return;
  newInvoice();
  input('invoiceNumber').focus();
});

newInvoice();
newButton.disabled = false;
printButton.disabled = false;
