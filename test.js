// Smoke test: uploads files via FTP (needs curl) and checks what would be sent to telegram.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {promisify} = require('util');
const execFile = promisify(require('child_process').execFile);

// Fake fetch, so nothing is sent to telegram
const sent = [];
global.fetch = async (url, {body}) => {
    const [field, file] = [...body].find(([name]) => name !== 'chat_id');
    sent.push([url, body.get('chat_id'), field, file.name, file.size]);

    return {ok: !file.name.startsWith('fail'), status: 500, text: async () => 'telegram is down'};
};
const call = (method, field, filename, size) => [`https://api.telegram.org/botx/${method}`, '1', field, filename, size];

const Ftp2Telegram = require('./lib/Ftp2telegram');
const app = new Ftp2Telegram({
    ftp: {
        url: 'ftp://127.0.0.1:2121',
        pasv: {ip: '127.0.0.1', portMin: 21100, portMax: 21110},
        credentials: {user: 'pass'},
    },
    telegram: {token: 'x', chatIds: [1]},
});

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ftp2telegram-'));
const upload = (name, content, login = 'user:pass') => {
    fs.writeFileSync(path.join(tmp, name), content);
    return execFile('curl', ['-sS', '--max-time', '10', '-T', path.join(tmp, name), `ftp://${login}@127.0.0.1:2121/`]);
};

const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
    'base64',
);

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
        call('sendPhoto', 'photo', 'a.png', png.length),
        call('sendAnimation', 'animation', 'b.gif', 10),
        call('sendDocument', 'document', 'c.json', 7),
        call('sendDocument', 'document', 'd.txt', 10),
    ]);

    // curl exit code 67: login denied
    await assert.rejects(upload('e.png', png, 'user:wrong'), {code: 67});
    assert.strictEqual(sent.length, 4);

    // files above the 50 MB telegram limit are refused, the server keeps running
    await assert.rejects(upload('big.bin', Buffer.alloc(51 * 1024 * 1024)));
    assert.strictEqual(sent.length, 4);
    await upload('f.txt', 'still works');
    assert.deepStrictEqual(sent[4], call('sendDocument', 'document', 'f.txt', 11));

    console.log('ok');
    process.exit(0);
})().catch((error) => {
    console.error(error);
    process.exit(1);
});
