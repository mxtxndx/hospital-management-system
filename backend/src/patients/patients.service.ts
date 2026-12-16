import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class PatientsService {
  constructor(private prisma: PrismaService) {}

  async create(data: any) {
    return this.prisma.patient.create({ data });
  }

  async findAll(userId:string|undefined,skip = 0, take = 10, search="") {
    return this.prisma.patient.findMany({
      where:{...(userId?{appointments:{some:{doctor:{userId}}}}:{}),OR:[{name:{contains:search,mode:"insensitive"}},{contact:{contains:search}}]},orderBy:{createdAt:"desc"},skip,
      take,
      select:{id:true,name:true,age:true,gender:true,contact:true},
    });
  }

  async findById(id: string) {
    return this.prisma.patient.findUnique({
      where: { id },
      select:{id:true,name:true,age:true,gender:true,contact:true},
    });
  }

  async update(id: string, data: any) {
    return this.prisma.patient.update({ where: { id }, data });
  }

  async delete(id: string) {
    return this.prisma.patient.delete({ where: { id } });
  }
}

