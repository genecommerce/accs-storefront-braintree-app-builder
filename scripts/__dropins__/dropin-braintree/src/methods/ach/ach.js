import { events } from '@dropins/tools/event-bus.js';
import createPaymentMethod from '../../helpers/createPaymentMethod.js';
import getBaseCurrency from '../../helpers/getBaseCurrency.js';
import getCart from '../../helpers/getCart.js';
import getClientToken from '../../helpers/getClientToken.js';
import getConfig from '../../helpers/getConfig.js';
import createAchSdk from './sdk.js';

const code = 'braintree_ach_oope';
const formatUsd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const unavailable = 'ACH is unavailable. Choose another payment method.';

const checkoutBillingAddress = () => (
  events.lastPayload('checkout/updated') || events.lastPayload('checkout/initialized')
)?.billingAddress;

// Match Checkout's drop-in field markup while keeping the ACH inputs native.
const inputField = (name, label, { placeholder = label, attributes = '', hidden = false } = {}) => `
  <div class="dropin-field braintree-ach__field" ${hidden ? 'hidden' : ''}>
    <div class="dropin-field__content">
      <div class="dropin-input-container dropin-input-container--primary dropin-input-container--floating">
        <div class="dropin-input-label-container">
          <input id="braintree-ach-${name}" name="${name}" placeholder="${placeholder}"
                 class="dropin-input dropin-input--medium dropin-input--primary dropin-input--floating"
                 autocomplete="off" required ${attributes} ${hidden ? 'disabled' : ''}>
          <label for="braintree-ach-${name}" class="dropin-input__label--floating">${label} *</label>
        </div>
      </div>
    </div>
  </div>`;

const selectField = (name, label, options) => `
  <div class="dropin-field braintree-ach__field">
    <div class="dropin-field__content">
      <div class="dropin-picker dropin-picker__medium dropin-picker__floating dropin-picker__selected">
        <select id="braintree-ach-${name}" name="${name}"
                class="dropin-picker__select dropin-picker__select--primary dropin-picker__select--medium dropin-picker__select--floating">
          ${options.map(([value, text]) => `<option class="dropin-picker__option" value="${value}">${text}</option>`).join('')}
        </select>
        <img src="/icons/chevron-down.svg" class="dropin-picker__chevronDown" alt="">
        <label for="braintree-ach-${name}" class="dropin-picker__floatingLabel">${label}</label>
      </div>
    </div>
  </div>`;

function mount(container, { getPlaceOrderLabel, isSelected }) {
  container.innerHTML = `
    <fieldset class="braintree-ach" disabled>
      ${inputField('bankName', 'Bank name')}
      ${inputField('routingNumber', 'Routing number', {
    placeholder: '011000015',
    attributes: 'inputmode="numeric" pattern="[0-9]{9}" maxlength="9"',
  })}
      ${inputField('accountNumber', 'Account number', {
    placeholder: '1000000000',
    attributes: 'type="password" inputmode="numeric" pattern="[0-9]+"',
  })}
      ${selectField('accountType', 'Account type', [['checking', 'Checking'], ['savings', 'Savings']])}
      ${selectField('ownershipType', 'Account ownership', [['personal', 'Personal'], ['business', 'Business']])}
      ${inputField('firstName', 'Account holder first name', { placeholder: 'Joe' })}
      ${inputField('lastName', 'Account holder last name', { placeholder: 'Bloggs' })}
      ${inputField('businessName', 'Business name', { hidden: true })}
      <p class="braintree-ach__mandate"></p>
      <label class="braintree-ach__consent">
        <input type="checkbox" name="consent" required> I authorize this ACH debit.
      </label>
    </fieldset>`;
  const fields = Object.fromEntries(
    [...container.querySelectorAll('[name]')].map((field) => [field.name, field]),
  );
  const { consent, ownershipType } = fields;
  const fieldset = container.querySelector('fieldset');
  const mandate = container.querySelector('.braintree-ach__mandate');
  const value = (name) => fields[name].value.trim();
  let approved;
  let merchantName;
  let settingsStatus = 'Loading ACH payment details…';
  let disposed = false;
  let wasMounted = container.isConnected;
  let observer;
  let sdk;
  let cancel;
  const cancelled = new Promise((resolve) => { cancel = resolve; });

  const startSdk = () => {
    if (!sdk) {
      sdk = getClientToken().then(createAchSdk).catch(() => {
        sdk = undefined;
        return null;
      });
    }
    return sdk;
  };
  const readPayment = () => {
    const billing = checkoutBillingAddress();
    const total = getCart()?.total?.includingTax;
    const personal = ownershipType.value === 'personal';
    const holder = personal ? [value('firstName'), value('lastName')].join(' ') : value('businessName');
    const billingAddress = {
      streetAddress: billing?.street?.[0],
      extendedAddress: billing?.street?.[1],
      locality: billing?.city,
      region: billing?.region?.code,
      postalCode: billing?.postCode,
    };
    const validBilling = billing?.country?.code === 'US'
      && ['streetAddress', 'locality', 'region', 'postalCode'].every((key) => (
        Boolean(billingAddress[key]?.trim())
      ));
    const usd = total?.currency === 'USD' && Number.isFinite(total.value) && total.value > 0;
    const button = getPlaceOrderLabel?.() || 'Place Order';
    const date = new Date().toLocaleDateString('en-US');
    const text = usd ? [
      `By clicking “${button}”, I authorize Braintree, a PayPal service, on behalf of ${merchantName}`,
      `to verify my bank account information using bank information and consumer reports and I authorize ${merchantName}`,
      'to initiate a one-time ACH/electronic debit to my account as follows:',
      `Account holder: ${holder.trim() || '—'}, Financial Institution: ${value('bankName') || '—'},`,
      `${value('accountType') === 'checking' ? 'Checking' : 'Savings'} Account Number: ${value('accountNumber').slice(-4) || '—'},`,
      `Routing Number: ${value('routingNumber') || '—'}, Amount: ${formatUsd.format(total.value)}, Authorization Date: ${date}.`,
    ].join(' ') : 'A positive USD order total is required to pay by ACH.';
    return {
      text, billingAddress, validBilling, usd,
    };
  };

  const clearConsent = () => {
    approved = undefined;
    consent.checked = false;
  };
  const refreshMandate = () => {
    if (settingsStatus) {
      if (mandate.textContent !== settingsStatus) mandate.textContent = settingsStatus;
      return null;
    }
    const payment = readPayment();
    const signature = JSON.stringify([payment.text, payment.billingAddress, payment.validBilling]);
    if (approved?.signature !== signature) clearConsent();
    if (mandate.textContent !== payment.text) mandate.textContent = payment.text;
    return { ...payment, signature };
  };

  const onInput = ({ target }) => {
    if (target === consent) return;
    clearConsent();
    if (target === ownershipType) {
      const personal = ownershipType.value === 'personal';
      ['firstName', 'lastName', 'businessName'].forEach((name) => {
        const field = fields[name];
        field.disabled = personal === (name === 'businessName');
        field.closest('.braintree-ach__field').hidden = field.disabled;
        if (field.disabled) field.value = '';
      });
    }
    refreshMandate();
  };

  container.addEventListener('input', onInput);
  consent.addEventListener('change', () => {
    const { checked } = consent;
    const displayed = mandate.textContent;
    const payment = refreshMandate();
    consent.checked = checked && displayed === payment?.text;
    if (consent.checked) approved = { signature: payment.signature };
  });
  const subscriptions = ['cart/data', 'checkout/updated', 'checkout/initialized'].map((name) => (
    events.on(name, refreshMandate)
  ));
  refreshMandate();
  const settingsReady = (async () => {
    let name;
    let baseCurrency;
    try {
      [name, baseCurrency] = await Promise.all([
        getConfig().then((config) => config.braintree_ach_oope?.merchantName),
        getBaseCurrency(),
      ]);
    } catch {
      name = null;
    }
    if (disposed) return;
    merchantName = (typeof name === 'string' && name.trim()) || null;
    settingsStatus = unavailable;
    if (merchantName) {
      settingsStatus = baseCurrency === 'USD' ? '' : 'ACH requires a USD base currency. Choose another payment method.';
    }
    fieldset.disabled = Boolean(settingsStatus);
    refreshMandate();
    if (!settingsStatus) startSdk();
  })();

  const requestPaymentMethod = async () => {
    await Promise.race([settingsReady, cancelled]);
    if (disposed || settingsStatus) throw new Error(disposed ? unavailable : settingsStatus);
    const payment = refreshMandate();
    const {
      billingAddress, validBilling, usd, signature,
    } = payment;
    const authorization = approved;
    if (!usd || !validBilling) {
      throw new Error('ACH requires a positive USD order total and a complete US billing address.');
    }
    const required = Object.values(fields).filter((field) => !field.disabled && field !== consent);
    const invalid = required.find((field) => !field.checkValidity() || !field.value.trim());
    if (invalid) {
      invalid.focus();
      invalid.reportValidity();
      throw new Error('Check the bank details and complete all required ACH fields.');
    }
    const assertConsent = () => {
      if (disposed || !isSelected() || !consent.checked || !authorization
        || approved !== authorization
        || refreshMandate().signature !== signature) {
        throw new Error('Review the ACH mandate and authorize the debit before placing the order.');
      }
    };
    assertConsent();
    const ready = await Promise.race([startSdk(), cancelled]);
    assertConsent();
    if (!ready) throw new Error('ACH could not be initialized. Try again or choose another payment method.');
    const personal = ownershipType.value === 'personal';
    const bankDetails = {
      routingNumber: value('routingNumber'),
      accountNumber: value('accountNumber'),
      accountType: value('accountType'),
      ownershipType: ownershipType.value,
      billingAddress,
      ...(personal ? {
        firstName: value('firstName'), lastName: value('lastName'),
      } : { businessName: value('businessName') }),
    };
    let payload;
    try {
      payload = await Promise.race([
        ready.bankAccount.tokenize({ bankDetails, mandateText: mandate.textContent }),
        cancelled,
      ]);
    } catch {
      throw new Error('Braintree could not accept these bank details. Check them and try again.');
    }
    assertConsent();
    if (!payload?.nonce) throw new Error('Braintree did not return an ACH payment token. Try again.');
    return { nonce: payload.nonce, deviceData: ready.deviceData, assertAuthorized: assertConsent };
  };

  const teardown = () => {
    if (disposed) return;
    disposed = true;
    observer.disconnect();
    cancel();
    subscriptions.forEach((subscription) => subscription.off());
    container.removeEventListener('input', onInput);
    clearConsent();
    Object.values(fields).forEach((field) => { field.value = ''; });
    container.replaceChildren();
    sdk?.then((ready) => ready?.teardown()).catch(() => {});
  };

  // Checkout can also replace a slot when syncing its cart without a selection click.
  observer = new MutationObserver(() => {
    if (container.isConnected) wasMounted = true;
    else if (wasMounted) teardown();
  });
  observer.observe(document.body, { childList: true, subtree: true });

  return { requestPaymentMethod, teardown, clearSelectedPaymentMethod: clearConsent };
}

export default createPaymentMethod({ code, wallet: false, mount });
