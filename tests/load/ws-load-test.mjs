/**
 * KRIKBUZZ LIVE — 50-Client Concurrent WebSocket Load Test
 * Usage:
 *   API_URL=http://127.0.0.1:4000 WS_URL=ws://127.0.0.1:4000/ws CLIENTS=50 BALLS=6 node tests/load/ws-load-test.mjs
 */
import WebSocket from 'ws';

const API_URL = (process.env.API_URL || 'http://127.0.0.1:4000').replace(/\/$/, '');
const WS_URL = (process.env.WS_URL || 'ws://127.0.0.1:4000/ws').replace(/\/$/, '');
const MATCH_ID = process.env.MATCH_ID || 'demo';
const CLIENTS = Number(process.env.CLIENTS || 50);
const TARGET_BALLS = Number(process.env.BALLS || 5);
const TIMEOUT_MS = Number(process.env.TIMEOUT_MS || 35_000);

function percentile(values, p) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return Number(sorted[idx].toFixed(2));
}

async function run() {
  const startMem = process.memoryUsage();
  const healthRes = await fetch(`${API_URL}/api/health`);
  if (!healthRes.ok) {
    throw new Error(`Health check failed: HTTP ${healthRes.status}`);
  }

  const clientStates = [];
  let connectFailures = 0;

  // Open all 50 WebSocket clients concurrently
  const openPromises = Array.from({ length: CLIENTS }, (_, idx) => {
    return new Promise((resolve) => {
      const st = {
        id: idx,
        connected: false,
        seqs: [],
        duplicates: 0,
        gaps: 0,
        latenciesMs: [],
        reconnected: false,
        ws: null,
      };
      clientStates.push(st);

      const ws = new WebSocket(`${WS_URL}?matchId=${encodeURIComponent(MATCH_ID)}`);
      st.ws = ws;

      const timer = setTimeout(() => {
        if (!st.connected) {
          connectFailures += 1;
          ws.terminate();
          resolve();
        }
      }, 10_000);

      ws.on('open', () => {
        st.connected = true;
        clearTimeout(timer);
        resolve();
      });

      ws.on('message', (data) => {
        try {
          const msg = JSON.parse(data.toString('utf-8'));
          if (msg.type === 'ball') {
            const receivedAt = Date.now();
            const sentAt = Date.parse(msg.timestamp);
            if (Number.isFinite(sentAt)) {
              st.latenciesMs.push(Math.max(0, receivedAt - sentAt));
            }
            if (st.seqs.includes(msg.seq)) {
              st.duplicates += 1;
            } else {
              if (st.seqs.length > 0 && msg.seq !== st.seqs[st.seqs.length - 1] + 1) {
                st.gaps += 1;
              }
              st.seqs.push(msg.seq);
            }
          }
        } catch {
          // ignore malformed
        }
      });

      ws.on('error', () => {
        if (!st.connected) {
          connectFailures += 1;
          clearTimeout(timer);
          resolve();
        }
      });
    });
  });

  await Promise.all(openPromises);
  console.log(`[load] Opened ${CLIENTS - connectFailures}/${CLIENTS} WS connections.`);

  // Wait until clients receive at least TARGET_BALLS deliveries or timeout
  const deadline = Date.now() + TIMEOUT_MS;
  while (Date.now() < deadline) {
    const ready = clientStates.filter((c) => c.seqs.length >= TARGET_BALLS).length;
    if (ready === CLIENTS - connectFailures && ready > 0) break;
    await new Promise((r) => setTimeout(r, 250));
  }

  // Test reconnection + replay on client #0
  let replayOk = false;
  const c0 = clientStates[0];
  if (c0 && c0.seqs.length >= 2) {
    const rewindTo = c0.seqs[0];
    const expectedTail = c0.seqs.slice(1);
    c0.ws.close();
    replayOk = await new Promise((resolve) => {
      const rws = new WebSocket(
        `${WS_URL}?matchId=${encodeURIComponent(MATCH_ID)}&since=${rewindTo}`,
      );
      const replayed = [];
      const t = setTimeout(() => {
        rws.terminate();
        resolve(false);
      }, 6000);
      rws.on('message', (d) => {
        const msg = JSON.parse(d.toString('utf-8'));
        if (msg.type === 'ball') replayed.push(msg.seq);
        if (msg.type === 'system' && msg.event === 'replay_complete') {
          clearTimeout(t);
          rws.close();
          const allPresent = expectedTail.every((s) => replayed.includes(s));
          resolve(allPresent && replayed.length >= expectedTail.length);
        }
      });
      rws.on('error', () => {
        clearTimeout(t);
        resolve(false);
      });
    });
  }

  // Close all remaining sockets
  for (const st of clientStates) {
    try {
      st.ws?.close();
    } catch {
      // ignore
    }
  }

  const allLatencies = clientStates.flatMap((c) => c.latenciesMs);
  const totalDuplicates = clientStates.reduce((a, c) => a + c.duplicates, 0);
  const totalGaps = clientStates.reduce((a, c) => a + c.gaps, 0);
  const clientsMeetingTarget = clientStates.filter((c) => c.seqs.length >= TARGET_BALLS).length;
  const endMem = process.memoryUsage();

  const report = {
    clientsRequested: CLIENTS,
    clientsConnected: CLIENTS - connectFailures,
    connectSuccessRate: `${(((CLIENTS - connectFailures) / CLIENTS) * 100).toFixed(1)}%`,
    clientsMeetingTarget,
    targetBallsPerClient: TARGET_BALLS,
    totalBallEventsReceived: allLatencies.length,
    duplicateEvents: totalDuplicates,
    sequenceGaps: totalGaps,
    replayVerified: replayOk,
    latencyMs: {
      p50: percentile(allLatencies, 50),
      p95: percentile(allLatencies, 95),
      p99: percentile(allLatencies, 99),
      max: percentile(allLatencies, 100),
    },
    clientHeapMb: Number((endMem.heapUsed / 1024 / 1024).toFixed(2)),
    clientHeapDeltaMb: Number(((endMem.heapUsed - startMem.heapUsed) / 1024 / 1024).toFixed(2)),
  };

  console.log(JSON.stringify(report, null, 2));

  if (
    connectFailures > 0 ||
    clientsMeetingTarget < CLIENTS ||
    totalDuplicates > 0 ||
    totalGaps > 0 ||
    !replayOk ||
    report.latencyMs.p95 > 1000
  ) {
    process.exitCode = 1;
  }
}

run().catch((err) => {
  console.error('[load] Fatal error:', err);
  process.exit(1);
});
