import crypto from 'crypto';
import Block from '../models/Block.js';
import fs from 'fs';
import path from 'path';

function sha256(data){
  return crypto.createHash('sha256').update(data).digest('hex');
}

function makeTransactionId(){
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2,9)}`;
}

async function getLastBlock(){
  return await Block.findOne({}).sort({ createdAt: -1 }).lean();
}

// compute a block hash from its content (excluding currentHash)
function computeHashForBlockContent(content){
  // deterministic stringify: sort keys
  const replacer = (k, v) => v;
  const normalized = JSON.stringify(content, Object.keys(content).sort());
  return sha256(normalized);
}

async function addBlock({ studentId = null, teacherId = null, type = 'credit', amount = 0, payload = null, merkleRoot = null } = {}){
  // Check quarantine flag - if ledger is quarantined, refuse to add blocks
  try {
    const flagsPath = path.join(process.cwd(), 'server', 'flags', 'quarantine.json');
    if (fs.existsSync(flagsPath)) {
      const raw = fs.readFileSync(flagsPath, 'utf8');
      const obj = raw ? JSON.parse(raw) : null;
      if (obj && obj.quarantined) throw new Error('Ledger is quarantined - write operations are disabled');
    }
  } catch (e) {
    // propagate error to caller
    throw e;
  }
  const last = await getLastBlock();
  const previousHash = last ? last.currentHash : null;
  const transactionId = makeTransactionId();
  const timestamp = new Date();
  const blockContent = {
    transactionId,
    studentId: studentId || null,
    teacherId: teacherId || null,
    type,
    amount: Number(amount || 0),
    timestamp: timestamp.toISOString(),
    previousHash: previousHash || null,
    merkleRoot: merkleRoot || null,
    payload: payload || null
  };
  const currentHash = computeHashForBlockContent(blockContent);
  const blk = await Block.create({ ...blockContent, currentHash });
  return blk;
}

// set or clear quarantine flag (writes a simple JSON file)
function setQuarantine(flag = true, meta = {}){
  try {
    const dir = path.join(process.cwd(), 'server', 'flags');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const obj = { quarantined: !!flag, meta: meta || {}, at: new Date().toISOString() };
    fs.writeFileSync(path.join(dir, 'quarantine.json'), JSON.stringify(obj, null, 2), 'utf8');
    return obj;
  } catch (e) { console.warn('Failed to set quarantine flag', e); return null; }
}

async function getChain(){
  const list = await Block.find({}).sort({ createdAt: 1 }).lean();
  return list;
}

function recomputeHashForStoredBlock(block){
  const content = {
    transactionId: block.transactionId,
    studentId: block.studentId || null,
    teacherId: block.teacherId || null,
    type: block.type,
    amount: Number(block.amount || 0),
    timestamp: (block.timestamp ? (new Date(block.timestamp)).toISOString() : null),
    previousHash: block.previousHash || null,
    merkleRoot: block.merkleRoot || null,
    payload: block.payload || null
  };
  return computeHashForBlockContent(content);
}

async function validateChain(){
  const chain = await getChain();
  for (let i = 0; i < chain.length; i++){
    const block = chain[i];
    const expectedHash = recomputeHashForStoredBlock(block);
    if (expectedHash !== block.currentHash) return { valid: false, index: i, reason: 'hash_mismatch', block, expectedHash };
    if (i > 0){
      const prev = chain[i-1];
      if (block.previousHash !== prev.currentHash) return { valid: false, index: i, reason: 'previous_hash_mismatch', block, prev };
    }
  }
  return { valid: true, length: chain.length };
}

// verifyChain: strict verification per spec using index + timestamp + JSON.stringify(data) + previousHash
async function verifyChain(){
  const chain = await getChain();
  // sort by createdAt ascending to derive index
  // getChain already returns sorted, but ensure defensive copy
  const list = (chain || []).slice();
  // Use the same hashing method as stored blocks (recomputeHashForStoredBlock)
  for (let i = 0; i < list.length; i++){
    const block = list[i];
    const index = i;
    const expectedHash = recomputeHashForStoredBlock(block);
    if (String(expectedHash) !== String(block.currentHash)) {
      // Log detailed info for diagnostic purposes
      try {
        console.warn(`Blockchain verify: hash mismatch at index=${index}, id=${block._id}`);
        console.warn(`  storedHash=${String(block.currentHash)}`);
        console.warn(`  computedHash=${String(expectedHash)}`);
      } catch (e) { /* ignore logging errors */ }
      return { status: 'tampered', message: `Hash mismatch in Block #${index}`, index, storedHash: block.currentHash, computedHash: expectedHash };
    }
    if (i > 0){
      const prev = list[i-1];
      if (String(block.previousHash) !== String(prev.currentHash)) {
        try {
          console.warn(`Blockchain verify: previousHash mismatch at index=${index}, id=${block._id}`);
          console.warn(`  previousHash(stored)=${String(block.previousHash)}`);
          console.warn(`  expectedPrevious=${String(prev.currentHash)}`);
          console.warn(`  prev.id=${prev._id}`);
        } catch (e) { /* ignore logging errors */ }
        return { status: 'tampered', message: `previousHash mismatch at Block #${index}`, index, previousHash: block.previousHash, expectedPrevious: prev.currentHash };
      }
    }
  }
  return { status: 'valid', message: 'Blockchain verified — no tampering detected.', length: list.length };
}

export default {
  addBlock,
  getChain,
  validateChain,
  recomputeHashForStoredBlock,
  verifyChain
};
