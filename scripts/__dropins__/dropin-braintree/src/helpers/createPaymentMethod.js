import * as checkoutApi from '@dropins/storefront-checkout/api.js';
import * as orderApi from '@dropins/storefront-order/api.js';
import { events } from '@dropins/tools/event-bus.js';
import getClientToken from './getClientToken.js';
import errors from './errors.js';
import getPaymentAdditionalData from './getPaymentAdditionalData.js';

/** Own one rendered payment method and its subscriptions. */
export default function createPaymentMethod({
  code, wallet, getOptions, getRequestOptions, mount,
}) {
  let instance;
  let container;
  let active = false;
  let processing = false;
  let generation = 0;
  let renderGeneration = 0;
  let subscriptions = [];
  let options;
  let refresh = Promise.resolve();

  const dispose = async () => {
    active = false;
    generation += 1;
    renderGeneration += 1;
    subscriptions.forEach((subscription) => subscription.off());
    subscriptions = [];
    const previous = instance;
    instance = undefined;
    if (previous) await previous.teardown();
  };

  const initialize = async () => {
    if (!active || processing) return;
    const render = renderGeneration;
    const target = container;
    const integration = options;
    generation += 1;
    const current = generation;
    const previous = instance;
    instance = undefined;
    if (previous) await previous.teardown();
    if (!active || render !== renderGeneration || current !== generation) return;
    const paymentOptions = await getOptions(await getClientToken());
    if (!active || render !== renderGeneration || current !== generation) return;
    const created = await window.braintree.dropin.create({
      ...paymentOptions,
      container: target.querySelector('.braintree_payment'),
      dataCollector: true,
    });
    if (!active || render !== renderGeneration || current !== generation) {
      await created.teardown();
      return;
    }
    instance = created;
    if (wallet) {
      instance.on('paymentMethodRequestable', ({ paymentMethodIsSelected }) => {
        if (active && render === renderGeneration && instance === created
          && !processing && paymentMethodIsSelected) {
          integration.submit({ code }).catch(() => {});
        }
      });
    }
  };

  const scheduleRefresh = () => {
    const render = renderGeneration;
    const target = container;
    refresh = refresh.then(() => (render === renderGeneration ? initialize() : undefined))
      .catch(async (error) => {
        if (active && render === renderGeneration) await errors.addError(error, target);
      });
    return refresh;
  };

  const handler = async (ctx, integration) => {
    const teardown = dispose();
    const render = renderGeneration;
    await teardown;
    if (render !== renderGeneration) return;
    // A detached SDK can remain pending; a fresh render must not share its queue.
    refresh = Promise.resolve();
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
      events.on('braintree/selection', ({ code: selected }) => {
        if (selected !== code) dispose().catch(console.error);
      }),
      events.on('cart/reset', () => dispose().catch(console.error)),
      events.on('order/placed', () => dispose().catch(console.error)),
    ];
    // The host mounts the slot after this renderer returns. Awaiting the SDK
    // here would leave its hosted-field iframes detached and unable to load.
    if (mount) {
      instance = mount(container.querySelector('.braintree_payment'), integration);
    } else {
      subscriptions.push(events.on('cart/data', scheduleRefresh));
      scheduleRefresh();
    }
  };

  const placeOrder = async ({ cartId }) => {
    if (processing) return;
    if (!active || !instance) {
      const error = new Error('The selected payment method is not ready. Please try again.');
      if (active && container) await errors.addError(error, container);
      throw error;
    }
    const current = instance;
    const target = container;
    const isCurrent = () => active && target.isConnected && instance === current
      && options.isSelected();
    processing = true;
    errors.removeErrors(container);
    try {
      const requestOptions = getRequestOptions ? await getRequestOptions() : {};
      const payload = await current.requestPaymentMethod(requestOptions);
      if (mount && !isCurrent()) return;
      await checkoutApi.setPaymentMethod({
        code, additional_data: getPaymentAdditionalData(payload),
      });
      if (mount && !isCurrent()) return;
      payload.assertAuthorized?.();
      await orderApi.placeOrder(cartId);
    } catch (error) {
      if (mount && !isCurrent()) return;
      current.clearSelectedPaymentMethod();
      await errors.addError(error, target);
      throw error;
    } finally {
      processing = false;
    }
  };

  return { handler, placeOrder, dispose };
}
