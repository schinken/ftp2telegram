module.exports = {
    ftp: {
        url: 'ftp://0.0.0.0:21',

        pasv: {
            // Needed in docker: the ip of the docker host
            // ip: '192.168.1.2',

            // In docker, this has to match the published ports
            portMin: 21000,
            portMax: 21010,
        },
        credentials: {
            username: 'password',
        },
    },

    telegram: {
        token: 'xxxxxxxxxxxxxxxxxxxxxxxxx',
        chatIds: [-1337],
    },
};
