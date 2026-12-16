import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class MedicalRecordsService {
    constructor(private prisma: PrismaService) { }

    async create(data: {
        patientId: string;
        doctorId: string;
        diagnosis: string;
        prescription: string;
    }) {
        return this.prisma.medicalRecord.create({
            data,
            include: {
                patient: {select:{id:true,name:true}},
                doctor: {
                    include: { user: {select:{id:true,name:true}} },
                },
            },
        });
    }

    async findAll(userId:string|undefined,) {
        return this.prisma.medicalRecord.findMany({where:userId?{doctor:{userId}}:{},include: {
                patient: {select:{id:true,name:true}},
                doctor: {
                    include: { user: {select:{id:true,name:true}} },
                },
                attachments: true,
            },
        });
    }

    async findByPatient(patientId: string,userId?:string) {
        return this.prisma.medicalRecord.findMany({
            where: { patientId, ...(userId?{doctor:{userId}}:{}) },
            include: {
                doctor: {
                    include: { user: {select:{id:true,name:true}} },
                },
                attachments: true,
            },
            orderBy: { createdAt: 'desc' },
        });
    }

    async findOne(id: string) {
        const record = await this.prisma.medicalRecord.findUnique({
            where: { id },
            include: {
                patient: {select:{id:true,name:true}},
                doctor: {
                    include: { user: {select:{id:true,name:true}} },
                },
                attachments: true,
            },
        });

        if (!record) {
            throw new NotFoundException(`Medical record with ID ${id} not found`);
        }

        return record;
    }

    async update(
        id: string,
        data: { diagnosis?: string; prescription?: string },
    ) {
        return this.prisma.medicalRecord.update({
            where: { id },
            data,
        });
    }

    async remove(id: string) {
        return this.prisma.medicalRecord.delete({
            where: { id },
        });
    }
}
