const sdkBase = 'https://js.braintreegateway.com/web/3.147.0/js/';
let modules;

const loadScript = (name) => new Promise((resolve, reject) => {
  const script = document.createElement('script');
  script.src = `${sdkBase}${name}.min.js`;
  script.onload = resolve;
  script.onerror = () => {
    script.remove();
    reject(new Error('ACH payment scripts could not be loaded.'));
  };
  document.head.append(script);
});

const loadModules = () => {
  if (!modules) {
    modules = (async () => {
      if (!window.braintree.client?.create || window.braintree.client.VERSION !== '3.147.0') {
        await loadScript('client');
      }
      const { client } = window.braintree;
      if (window.braintree.usBankAccount?.VERSION !== client.VERSION) {
        await loadScript('us-bank-account');
      }
      if (window.braintree.dataCollector?.VERSION !== client.VERSION) {
        await loadScript('data-collector');
      }
      const { usBankAccount, dataCollector } = window.braintree;
      return { client, usBankAccount, dataCollector };
    })().catch((error) => {
      modules = undefined;
      throw error;
    });
  }
  return modules;
};

export default async function createAchSdk(authorization) {
  const sdk = await loadModules();
  const client = await sdk.client.create({ authorization });
  let bankAccount;
  let collector;
  const teardown = async () => {
    await Promise.allSettled([bankAccount, collector].map(async (component) => (
      component?.teardown()
    )));
    await client.teardown();
  };
  try {
    bankAccount = await sdk.usBankAccount.create({ client });
    collector = await sdk.dataCollector.create({ client });
    return { bankAccount, deviceData: collector.deviceData, teardown };
  } catch (error) {
    await teardown();
    throw error;
  }
}
