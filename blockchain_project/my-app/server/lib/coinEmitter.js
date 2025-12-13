import { EventEmitter } from 'events';

const coinEmitter = new EventEmitter();
coinEmitter.setMaxListeners(1000);

export default coinEmitter;
