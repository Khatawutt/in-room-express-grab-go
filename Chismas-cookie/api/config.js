import { publicConfig, send } from '../lib/shared.js';
export default function handler(req, res) {
  send(res, 200, publicConfig());
}
