const MagicBytes = require('magic-bytes.js');
const logger = require('./Logger');

class TelegramProxy {
    constructor(config) {
        this.config = config;
    }

    async send(filename, stream) {
        const buffer = stream.toBuffer();

        const mimeType = MagicBytes.filetypemime(buffer)[0];
        if (!mimeType) {
            logger.warn({filename}, "Can't determine Mime-Type");
        }

        const method = sendMethod(mimeType);
        const file = new Blob([buffer], {type: mimeType});

        logger.info({filename, mimeType}, 'Sending to telegram');

        this.config.chatIds.forEach((chatId) => {
            this.request(method, chatId, file, filename).catch((err) =>
                logger.error({err, filename, chatId}, 'Sending to telegram failed'),
            );
        });
    }

    async request(method, chatId, file, filename) {
        const form = new FormData();
        form.set('chat_id', chatId);
        // the file field is named after the method: sendPhoto -> photo
        form.set(method.slice(4).toLowerCase(), file, filename);

        const response = await fetch(`https://api.telegram.org/bot${this.config.token}/${method}`, {
            method: 'POST',
            body: form,
        });

        if (!response.ok) {
            throw new Error(`${method} failed: ${response.status} ${await response.text()}`);
        }
    }
}

function sendMethod(mimeType) {
    if (!mimeType) return 'sendDocument';
    if (mimeType === 'image/gif') return 'sendAnimation';
    if (mimeType.startsWith('image/')) return 'sendPhoto';
    if (mimeType.startsWith('video/')) return 'sendVideo';
    if (mimeType.startsWith('audio/')) return 'sendAudio';

    return 'sendDocument';
}

module.exports = TelegramProxy;
