const { withAndroidManifest } = require('expo/config-plugins');

const UPI_SCHEMES = ['upi', 'tez', 'phonepe', 'paytmmp', 'gpay', 'bhim'];

/**
 * Adds Android 11+ `<queries>` intent entries so Razorpay UPI app handoffs
 * (Google Pay, PhonePe, Paytm, BHIM) are discoverable in Play Store releases.
 */
module.exports = function withUpiQueries(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    if (!Array.isArray(manifest.queries)) {
      manifest.queries = [];
    }

    let queriesBlock = manifest.queries[0];
    if (!queriesBlock || typeof queriesBlock !== 'object') {
      queriesBlock = {};
      manifest.queries[0] = queriesBlock;
    }

    if (!Array.isArray(queriesBlock.intent)) {
      queriesBlock.intent = [];
    }

    const existingSchemes = new Set();
    for (const intent of queriesBlock.intent) {
      const dataEntries = Array.isArray(intent.data) ? intent.data : [];
      for (const entry of dataEntries) {
        const scheme = entry?.$?.['android:scheme'];
        if (scheme) existingSchemes.add(scheme);
      }
    }

    for (const scheme of UPI_SCHEMES) {
      if (existingSchemes.has(scheme)) continue;
      queriesBlock.intent.push({
        action: [{ $: { 'android:name': 'android.intent.action.VIEW' } }],
        data: [{ $: { 'android:scheme': scheme } }],
      });
    }

    return cfg;
  });
};
