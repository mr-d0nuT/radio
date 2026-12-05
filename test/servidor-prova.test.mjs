import { test } from 'node:test';
import assert from 'node:assert/strict';
import { esLocal } from '../tools/servidor-prova.mjs';

test('el pont deja pasar la red local', () => {
  for (const u of ['http://192.168.1.24:1400/x', 'http://10.0.0.5/', 'http://172.20.1.1:80/', 'http://169.254.3.3/'])
    assert.equal(esLocal(u), true, u);
});

test('el pont no es un proxy abierto', () => {
  for (const u of ['https://example.com/', 'http://8.8.8.8/', 'http://172.32.0.1/', 'http://192.169.1.1/', 'http://localhost:22/', 'http://127.0.0.1/', 'file:///etc/passwd', 'nada'])
    assert.equal(esLocal(u), false, u);
});
