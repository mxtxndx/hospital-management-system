import { FileInterceptor } from "@nestjs/platform-express";
import {
  UseInterceptors,
  UploadedFile,
  StreamableFile,
  Header,
} from "@nestjs/common";
import { Req } from "@nestjs/common";
import * as D from "../inputs";
import {
  Controller,
  Get,
  Post,
  Body,
  Put,
  Param,
  Delete,
  ParseUUIDPipe,
} from "@nestjs/common";
import { MedicalRecordsService } from "./medical-records.service";

@Controller("medical-records")
export class MedicalRecordsController {
  constructor(private readonly recordsService: MedicalRecordsService) {}

  @Post()
  create(
    @Body()
    createRecordDto: D.CreateMedicalRecords,
  ) {
    return this.recordsService.create(createRecordDto);
  }

  @Get()
  findAll(@Req() req: any) {
    return this.recordsService.findAll(
      req.user.role === "DOCTOR" ? req.user.id : undefined,
    );
  }

  @Get("patient/:patientId")
  findByPatient(
    @Req() req: any,
    @Param("patientId", ParseUUIDPipe) patientId: string,
  ) {
    return this.recordsService.findByPatient(
      patientId,
      req.user.role === "DOCTOR" ? req.user.id : undefined,
    );
  }

  @Post(":id/files")
  @UseInterceptors(
    FileInterceptor("file", {
      limits: { files: 1, fileSize: 5 * 1024 * 1024, fields: 0 },
    }),
  )
  upload(
    @Param("id", ParseUUIDPipe) id: string,
    @Req() req: any,
    @UploadedFile() file: { buffer: Buffer; originalname: string },
  ) {
    return this.recordsService.attach(id, req.user.id, file);
  }
  @Get(":id/files/:file")
  @Header("Cache-Control", "no-store")
  @Header("X-Content-Type-Options", "nosniff")
  async download(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("file", ParseUUIDPipe) file: string,
  ) {
    const result = await this.recordsService.download(id, file);
    const ext =
      result.mimeType === "application/pdf"
        ? "pdf"
        : result.mimeType === "image/png"
          ? "png"
          : "jpg";
    return new StreamableFile(result.payload!, {
      type: "application/octet-stream",
      disposition: 'attachment; filename="record-' + file + "." + ext + '"',
    });
  }
  @Get(":id")
  findOne(@Param("id", ParseUUIDPipe) id: string) {
    return this.recordsService.findOne(id);
  }

  @Put(":id")
  update(
    @Req() req: any,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() updateRecordDto: D.UpdateMedicalRecords,
  ) {
    return this.recordsService.update(id, updateRecordDto, req.user.id);
  }

  @Delete(":id")
  remove(@Param("id", ParseUUIDPipe) id: string) {
    return this.recordsService.remove(id);
  }
}
