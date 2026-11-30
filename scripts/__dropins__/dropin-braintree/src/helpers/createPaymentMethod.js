import * as checkoutApi from '@dropins/storefront-checkout/api.js';
import * as orderApi from '@dropins/storefront-order/api.js';
import { events } from '@dropins/tools/event-bus.js';
import getClientToken from './getClientToken.js';
import errors from './errors.js';
import getPaymentAdditionalData from './getPaymentAdditionalData.js';

/** Own one rendered payment method and its subscriptions. */
export default function createPaymentMethod({
  code, wallet, getOptions, getRequestOptions,
}) {
  let instance;
  let container;
  let active = false;
  let processing = false;
  let generation = 0;
  let subscriptions = [];
  let options;
  let refresh = Promise.resolve();

  const dispose = async () => {
    active = false;
    generation += 1;
    subscriptions.forEach((subscription) => subscription.off());
    subscriptions = [];
    const previous = instance;
    instance = undefined;
    if (previous) await previous.teardown();
  };

  const initialize = async () => {
    if (!active || processing) return;
    generation += 1;
    const current = generation;
    const previous = instance;
    instance = undefined;
    if (previous) await previous.teardown();
    if (!active || current !== generation) return;
    const paymentOptions = await getOptions(await getClientToken());
    const created = await window.braintree.dropin.create({
      ...paymentOptions,
      container: container.querySelector('.braintree_payment'),
      dataCollector: true,
    });
    if (!active || current !== generation) {
      await created.teardown();
      return;
    }
    instance = created;
    if (wallet) {
      instance.on('paymentMethodRequestable', ({ paymentMethodIsSelected }) => {
        if (active && !processing && paymentMethodIsSelected) {
          options.submit({ code }).catch(() => {});
        }
      });
    }
  };

  const scheduleRefresh = () => {
    refresh = refresh.then(initialize).catch(async (error) => {
      if (active) await errors.addError(error, container);
    });
    return refresh;
  };

  const handler = async (ctx, integration) => {
    await dispose();
    options = integration;
    active = true;
    container = document.createElement('div');
    container.className = 'braintree_wrapper';
    container.innerHTML = '<div class="braintree_errors"></div><div class="braintree_payment"></div>';
    if (wallet) {
      container.addEventListener('click', (event) => {
        if (options.validate() !== true) {
          event.preventDefault();
          event.stopImmediatePropagation();
        }
      }, true);
    }
    ctx.replaceHTML(container);
    subscriptions = [
      events.on('cart/data', scheduleRefresh),
      events.on('braintree/selection', ({ code: selected }) => {
        if (selected !== code) dispose().catch(console.error);
      }),
      events.on('cart/reset', () => dispose().catch(console.error)),
      events.on('order/placed', () => dispose().catch(console.error)),
    ];
    // The host mounts the slot after this renderer returns. Awaiting the SDK
    // here would leave its hosted-field iframes detached and unable to load.
    scheduleRefresh();
  };

  const placeOrder = async ({ cartId }) => {
    if (processing) return;
    if (!active || !instance) {
      const error = new Error('The selected payment method is not ready. Please try again.');
      if (active && container) await errors.addError(error, container);
      throw error;
    }
    const current = instance;
    processing = true;
    errors.removeErrors(container);
    try {
      const requestOptions = getRequestOptions ? await getRequestOptions() : {};
      const payload = await current.requestPaymentMethod(requestOptions);
      await checkoutApi.setPaymentMethod({
        code, additional_data: getPaymentAdditionalData(payload),
      });
      await orderApi.placeOrder(cartId);
    } catch (error) {
      current.clearSelectedPaymentMethod();
      await errors.addError(error, container);
      throw error;
    } finally {
      processing = false;
    }
  };

  return { handler, placeOrder, dispose };
}
