const TeleBot = require('telebot');
const MagicBytes = require('magic-bytes.js');
const logger = require('./Logger');

class TelegramProxy {

    constructor(config) {
        this.bot = new TeleBot(config.token);
        this.bot.start();

        this.config = config;
    }

    async send(filename, stream) {
        const buffer = stream.toBuffer();

        let mimeType = null;
        const mimeTypes = MagicBytes.filetypemime(buffer);
        if (mimeTypes.length > 0) {
            mimeType = mimeTypes[0];
        } else {
            logger.warn({filename}, "Can't determine Mime-Type");
        }

        const method = sendMethod(mimeType);

        logger.info({filename, mimeType}, 'Sending to telegram');

        this.config.chatIds.forEach(chatId => {
            this.bot[method](chatId, buffer, {fileName: filename})
                .catch(err => logger.error({err, filename, chatId}, 'Sending to telegram failed'));
        });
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
