import ws from 'k6/ws';
import { check } from 'k6';

export const options = {
  vus: 50,
  duration: '25s',
};

const WS_URL = __ENV.WS_URL || 'ws://127.0.0.1:4000/ws?matchId=demo';

export default function () {
  const seen = new Set();
  let lastSeq = 0;

  const res = ws.connect(WS_URL, {}, function (socket) {
    socket.on('message', (data) => {
      const msg = JSON.parse(data);
      if (msg.type === 'ball') {
        check(msg, {
          'ball has positive seq': (m) => Number.isInteger(m.seq) && m.seq > 0,
          'no duplicate seq': (m) => !seen.has(m.seq),
          'strictly increasing seq': (m) => m.seq > lastSeq,
        });
        seen.add(msg.seq);
        lastSeq = msg.seq;
      }
    });

    socket.setTimeout(() => {
      socket.close();
    }, 20000);
  });

  check(res, { 'WS upgrade status 101': (r) => r && r.status === 101 });
}
