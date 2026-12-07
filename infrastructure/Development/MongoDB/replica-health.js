const hello = db.hello();
if (hello.isWritablePrimary && hello.setName === 'rs0') quit(0);
if (hello.isreplicaset && !hello.setName) {
  const result = db.adminCommand({ replSetInitiate: { _id: 'rs0', members: [{ _id: 0, host: 'mongo.db.local:27017' }] } });
  if (!result.ok && result.codeName !== 'AlreadyInitialized') quit(1);
}
quit(1);
