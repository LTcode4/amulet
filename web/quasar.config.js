/* eslint global-require: 0 */

const { configure } = require('quasar/wrappers');
const EnvParser = require('./variables/parser')();

module.exports = configure(() => ({
  eslint: {
    warnings: true,
    errors: true,
  },

  boot: ['axios', 'gtm', 'sentry'],

  css: ['app.scss', 'tailwind.css'],

  extras: [

    'roboto-font',
    'material-icons',
  ],

  build: {
    target: {
      browser: ['es2019', 'edge88', 'firefox78', 'chrome87', 'safari13.1'],
      node: 'node16',
    },

    vueRouterMode: 'history',

    publicPath: process.env.PUBLIC_PATH || '/',
    env: EnvParser,

  },

  framework: {
    config: {},

    plugins: ['Notify'],
  },

  animations: ['fadeIn', 'fadeOut'],

  ssr: {

    pwa: false,

    prodPort: 3000,

    middlewares: [
      'render',
    ],
  },

  pwa: {
    workboxMode: 'generateSW',
    injectPwaMetaTags: true,
    swFilename: 'sw.js',
    manifestFilename: 'manifest.json',
    useCredentialsForManifestTag: false,
  },

  cordova: {
  },

  capacitor: {
    hideSplashscreen: true,
  },

  electron: {

    inspectPort: 5858,

    bundler: 'packager',

    packager: {
    },

    builder: {

      appId: 'org.web-interactive.amulet',
    },
  },

  bex: {
    contentScripts: ['my-content-script'],

  },
}));
