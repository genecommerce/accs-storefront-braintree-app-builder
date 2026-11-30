const getPaymentAdditionalData = ({ nonce, deviceData }) => {
  const additionalData = [{ key: 'payment_method_nonce', value: nonce }];
  if (deviceData) {
    additionalData.push({ key: 'device_data', value: deviceData });
  }
  return additionalData;
};

export default getPaymentAdditionalData;
