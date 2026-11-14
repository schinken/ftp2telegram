const bunyan = require('bunyan');

module.exports = bunyan.createLogger({
    name: 'ftp2telegram',
    serializers: bunyan.stdSerializers,
});
