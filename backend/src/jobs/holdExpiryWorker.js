const holdModel = require('../models/holdModel');
const env = require('../config/env');

let intervalHandle = null;
let isRunning = false;

async function runExpirySweep() {
  if (isRunning) return [];
  isRunning = true;
  try {
    const expiredIds = await holdModel.expireOverdueHolds();
    if (expiredIds.length > 0) {
      console.log(`[HoldExpiryWorker] Expired ${expiredIds.length} overdue hold(s).`);
    }
    return expiredIds;
  } catch (err) {
    console.error('[HoldExpiryWorker] Sweep error:', err.message);
    return [];
  } finally {
    isRunning = false;
  }
}

function startHoldExpiryWorker(intervalMs = env.expiryWorkerIntervalMs) {
  if (intervalHandle) return intervalHandle;
  intervalHandle = setInterval(() => {
    runExpirySweep();
  }, intervalMs);

  // Do not prevent process exit in CLI/test scripts
  if (typeof intervalHandle.unref === 'function') {
    intervalHandle.unref();
  }
  return intervalHandle;
}

function stopHoldExpiryWorker() {
  if (intervalHandle) {
    clearInterval(intervalHandle);
    intervalHandle = null;
  }
}

module.exports = {
  runExpirySweep,
  startHoldExpiryWorker,
  stopHoldExpiryWorker,
};
