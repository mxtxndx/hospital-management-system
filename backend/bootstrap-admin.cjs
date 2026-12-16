const { PrismaClient } = require('@prisma/client')
const bcrypt = require('bcrypt')
const db = new PrismaClient()
async function setup() {
  const {ADMIN_EMAIL:email,ADMIN_PASSWORD:password} = process.env
  if (!email?.includes('@') || !password || password.length<12 || Buffer.byteLength(password)>72)
    throw Error('Provide ADMIN_EMAIL and ADMIN_PASSWORD (12 characters minimum, 72 bytes maximum)')
  const passwordHash = await bcrypt.hash(password,12)
  await db.$transaction(async tx=>{
    if(await tx.user.count({where:{role:'ADMIN'}})) throw Error('Administrator already exists')
    await tx.user.create({data:{email,passwordHash,name:'Administrator',role:'ADMIN'}})
  },{isolationLevel:'Serializable'})
}
setup().catch(e=>{console.error(e.message);process.exitCode=1}).finally(()=>db.$disconnect())
