const test = require("node:test");
const assert = require("node:assert/strict");
require("reflect-metadata");
const { Access } = require("./dist/access");
const base = Object.getPrototypeOf(Access.prototype);
test("authorization after token verification", async (t) => {
  t.mock.method(base, "canActivate", async () => true);
  const logs = [];
  const access = new Access(
    {
      user: {
        findUnique: async () => ({
          role: "DOCTOR",
          id: "a",
          sessionVersion: 2,
          doctor: { id: "d" },
        }),
      },
      appointment: {
        findFirst: async ({ where }) =>
          where.patientId === "assigned" && where.doctorId === "d",
      },
    },
    { log: async (...args) => logs.push(args) },
  );
  function check(id, version = 2) {
    const req = { method: "GET", params: { id }, user: { id: "a", version } };
    return access.canActivate({
      getClass: () => class PatientsController {},
      getHandler: () => function findById() {},
      switchToHttp: () => ({ getRequest: () => req }),
    });
  }
  assert.equal(await check("assigned"), true);
  assert.equal(await check("other"), false);
  assert.match(logs[1][1], /^DENIED/);
  await assert.rejects(check("assigned", 1), /Unauthorized/);
});

test("portal scopes lookup to authenticated identity", async () => {
  const { Summary } = require("./dist/access");
  const db = {
    patient: {
      findUnique: async ({ where }) => {
        assert.deepEqual(where, { accountId: "self" });
        return null;
      },
    },
  };
  assert.deepEqual(
    await new Summary(db, {}).portal({ user: { id: "self" } }),
    [],
  );
});

test('admin production login requires a fresh authenticator code',async t=>{
 const {AuthService}=require('./dist/auth/auth.service')
 const {Secret,TOTP}=require('otpauth')
 const bcrypt=require('bcrypt')
 const secret=new Secret()
 const prev={...process.env}
 t.after(()=>{process.env=prev})
 process.env.NODE_ENV='production'
 process.env.HMS_TOTP_KEYS=JSON.stringify({sample:secret.base32})
 const passwordHash=await bcrypt.hash('sample',4)
 let used=false
 const service=new AuthService({findByEmail:async()=>({id:'sample',role:'ADMIN',passwordHash}),consumeCode:async()=>!used&& (used=true)}, {})
 await assert.rejects(service.validateUser('a','sample'))
 const code=new TOTP({secret}).generate()
 assert.equal((await service.validateUser('a','sample',code)).id,'sample')
 await assert.rejects(service.validateUser('a','sample',code))
})
