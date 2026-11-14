// Smoke test: uploads files via FTP (needs curl) and checks what would be sent to telegram.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {promisify} = require('util');
const execFile = promisify(require('child_process').execFile);

const sent = [];
const telegram = (method, filename, size) => {
    sent.push([method, filename, size]);
    return filename.startsWith('fail') ? Promise.reject(new Error('telegram is down')) : Promise.resolve();
};

// Fake telebot, so nothing is sent to telegram
class FakeBot {
    start() {}
}
for (const method of ['sendPhoto', 'sendAnimation', 'sendVideo', 'sendAudio', 'sendDocument']) {
    FakeBot.prototype[method] = (chatId, buffer, options) => telegram(method, options.fileName, buffer.length);
}
const telebotPath = require.resolve('telebot');
require.cache[telebotPath] = {id: telebotPath, filename: telebotPath, loaded: true, exports: FakeBot};

const Ftp2Telegram = require('./lib/Ftp2telegram');
const app = new Ftp2Telegram({
    ftp: {
        url: 'ftp://127.0.0.1:2121',
        pasv: {ip: '127.0.0.1', portMin: 21100, portMax: 21110},
        credentials: {user: 'pass'}
    },
    telegram: {token: 'x', chatIds: [1]}
});

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ftp2telegram-'));
const upload = (name, content, login = 'user:pass') => {
    fs.writeFileSync(path.join(tmp, name), content);
    return execFile('curl', ['-sS', '--max-time', '10', '-T', path.join(tmp, name), `ftp://${login}@127.0.0.1:2121/`]);
};

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

(async () => {
    await app.listen();

    // a failed send must not take the server down
    await upload('fail.png', png);
    sent.length = 0;

    await upload('a.png', png);
    await upload('b.gif', 'GIF89a\x01\x00\x01\x00');
    await upload('c.json', '{"a":1}');
    await upload('d.txt', 'plain text');

    assert.deepStrictEqual(sent, [
        ['sendPhoto', 'a.png', png.length],
        ['sendAnimation', 'b.gif', 10],
        ['sendDocument', 'c.json', 7],
        ['sendDocument', 'd.txt', 10],
    ]);

    // curl exit code 67: login denied
    await assert.rejects(upload('e.png', png, 'user:wrong'), {code: 67});
    assert.strictEqual(sent.length, 4);

    // files above the 50 MB telegram limit are refused, the server keeps running
    await assert.rejects(upload('big.bin', Buffer.alloc(51 * 1024 * 1024)));
    assert.strictEqual(sent.length, 4);
    await upload('f.txt', 'still works');
    assert.deepStrictEqual(sent[4], ['sendDocument', 'f.txt', 11]);

    console.log('ok');
    process.exit(0);
})().catch(error => {
    console.error(error);
    process.exit(1);
});
