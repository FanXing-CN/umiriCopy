import { bootstrapPlatform } from '../../shared/platform/bootstrapPlatform';
import App from './App.vue';
import { bilibiliPlatform } from './platform';

void bootstrapPlatform(App, bilibiliPlatform, 'bilibili-copy-app');
