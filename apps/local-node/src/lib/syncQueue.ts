import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { pushOrderToCloud } from './cloudSync.js';

type OrderPayload = {
  tenantId: string;
  venueId: string;
  nodeId: string;
  roomId: string;
  items: { name: string; qty: number }[];
  totalPrice: number;
  completedAt: string;
};

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const queueFile = join(__dirname, '..', '.sync-queue.json');

let queue: OrderPayload[] = [];

const loadQueue = () => {
  if (!existsSync(queueFile)) {
    queue = [];
    return;
  }
  try {
    const data = readFileSync(queueFile, 'utf-8');
    queue = JSON.parse(data) as OrderPayload[];
  } catch (err) {
    console.error('sync-queue load failed', err);
    queue = [];
  }
};

const persistQueue = () => {
  try {
    writeFileSync(queueFile, JSON.stringify(queue));
  } catch (err) {
    console.error('sync-queue persist failed', err);
  }
};

export const enqueue = (payload: OrderPayload) => {
  queue.push(payload);
  persistQueue();
};

export const flushQueue = async () => {
  if (!queue.length) return;
  const remaining: OrderPayload[] = [];
  for (const item of queue) {
    try {
      await pushOrderToCloud(item);
    } catch (err) {
      console.error('sync-queue flush failed', err);
      remaining.push(item);
    }
  }
  queue = remaining;
  persistQueue();
};

loadQueue();
flushQueue().catch((err) => console.error('sync-queue initial flush failed', err));
