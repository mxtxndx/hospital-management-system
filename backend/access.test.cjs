const test=require('node:test')
const assert=require('node:assert/strict')
require('reflect-metadata')
const {Access}=require('./dist/access')
const base=Object.getPrototypeOf(Access.prototype)
test('authorization after token verification',async t=>{
 t.mock.method(base,'canActivate',async()=>true)
 const logs=[]
 const access=new Access({
 user:{findUnique:async()=>({role:'DOCTOR',id:'a',sessionVersion:2,doctor:{id:'d'}})},
 appointment:{findFirst:async({where})=>where.patientId==='assigned' && where.doctorId==='d'}
 },{log:async(...args)=>logs.push(args)})
 function check(id,version=2){
 const req={method:'GET',params:{id},user:{id:'a',version}}
 return access.canActivate({getClass:()=>class PatientsController{},getHandler:()=>function findById(){},switchToHttp:()=>({getRequest:()=>req})})
 }
 assert.equal(await check('assigned'),true)
 assert.equal(await check('other'),false)
 assert.match(logs[1][1],/^DENIED/)
 await assert.rejects(check('assigned',1),/Unauthorized/)
})

test('portal scopes lookup to authenticated identity',async()=>{
 const {Summary}=require('./dist/access')
 const db={patient:{findUnique:async({where})=>{assert.deepEqual(where,{accountId:'self'});return null}}}
 assert.deepEqual(await new Summary(db,{}).portal({user:{id:'self'}}),[])
})
