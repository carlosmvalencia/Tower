import { Injectable, Logger, OnModuleInit, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Storage } from '@google-cloud/storage';
import { randomUUID } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Abstracción de almacenamiento de archivos.
 *
 * - STORAGE_BACKEND=local (dev): guarda en disco bajo UPLOADS_DIR y sirve
 *   por el endpoint estático /uploads.
 * - STORAGE_BACKEND=gcs (prod): sube a Cloud Storage (GCS_BUCKET) y genera
 *   signed URLs temporales para lectura.
 *
 * El "key" que se persiste en la BD es relativo (ej. "fuel/uuid.jpg"),
 * independiente del backend. getReadUrl(key) devuelve la URL servible.
 */
@Injectable()
export class StorageService implements OnModuleInit {
  private readonly logger = new Logger(StorageService.name);
  private backend: 'local' | 'gcs';
  private uploadsDir: string;
  private publicBaseUrl: string;
  private gcs?: Storage;
  private bucketName?: string;

  constructor(private readonly config: ConfigService) {
    this.backend = (this.config.get<string>('STORAGE_BACKEND', 'local') as 'local' | 'gcs');
    this.uploadsDir = this.config.get<string>('UPLOADS_DIR', path.join(process.cwd(), 'uploads'));
    // Para construir URLs absolutas en modo local (la API sirve /uploads)
    this.publicBaseUrl = this.config.get<string>('PUBLIC_API_URL', '');
    if (this.backend === 'gcs') {
      this.gcs = new Storage();
      this.bucketName = this.config.get<string>('GCS_BUCKET');
    }
  }

  onModuleInit() {
    if (this.backend === 'local') {
      fs.mkdirSync(this.uploadsDir, { recursive: true });
      this.logger.log(`Storage backend: local (${this.uploadsDir})`);
    } else {
      this.logger.log(`Storage backend: gcs (bucket=${this.bucketName})`);
    }
  }

  /**
   * Guarda un archivo y devuelve su key relativo.
   * @param folder ej. "fuel"
   * @param buffer contenido
   * @param originalName para extraer extensión
   * @param mimeType para metadata en GCS
   */
  async save(folder: string, buffer: Buffer, originalName: string, mimeType: string): Promise<string> {
    const ext = (originalName.split('.').pop() ?? 'bin').toLowerCase().replace(/[^a-z0-9]/g, '');
    const key = `${folder}/${randomUUID()}.${ext}`;

    if (this.backend === 'gcs') {
      const file = this.gcs!.bucket(this.bucketName!).file(key);
      try {
        await file.save(buffer, { contentType: mimeType, resumable: false });
      } catch (e) {
        this.logger.error(`No se pudo guardar ${key} en ${this.bucketName}: ${(e as Error).message}`);
        throw new ServiceUnavailableException(
          'No se pudo guardar el archivo. Intenta de nuevo en unos minutos y, si sigue fallando, avísale al administrador',
        );
      }
      return key;
    }

    // local
    const fullPath = path.join(this.uploadsDir, key);
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, buffer);
    return key;
  }

  /**
   * Devuelve una URL servible para leer el archivo.
   * - local: URL absoluta al endpoint estático /uploads/<key>
   * - gcs: signed URL válida por `expiresMinutes` (default 60)
   * `fileName`: nombre con el que se guarda si el usuario lo descarga.
   */
  async getReadUrl(key: string, expiresMinutes = 60, fileName?: string): Promise<string> {
    if (!key) return '';
    if (this.backend === 'gcs') {
      const [url] = await this.gcs!
        .bucket(this.bucketName!)
        .file(key)
        .getSignedUrl({
          action: 'read',
          expires: Date.now() + expiresMinutes * 60 * 1000,
          ...(fileName ? { responseDisposition: `inline; filename*=UTF-8''${encodeURIComponent(fileName)}` } : {}),
        });
      return url;
    }
    // local: el endpoint /uploads sirve los archivos
    const base = this.publicBaseUrl || '';
    return `${base}/uploads/${key}`;
  }

  /**
   * Copia un archivo de otro bucket del mismo proyecto, sin bajarlo.
   * Devuelve null si el archivo ya no existe (o en local, donde no hay bucket).
   */
  async copyFrom(bucket: string, sourceKey: string, folder: string): Promise<string | null> {
    if (this.backend !== 'gcs') return null;
    const ext = sourceKey.split('.').pop()!.toLowerCase();
    const key = `${folder}/${randomUUID()}.${ext}`;
    try {
      await this.gcs!.bucket(bucket).file(sourceKey).copy(this.gcs!.bucket(this.bucketName!).file(key));
      return key;
    } catch (e) {
      if ((e as { code?: number }).code === 404) return null;
      throw e;
    }
  }

  /** Si se puede guardar archivos. Para /health: así una falla de almacenamiento no pasa desapercibida. */
  async isReady(): Promise<boolean> {
    if (this.backend !== 'gcs') return true;
    try {
      // Listar pide el mismo permiso que el servidor usa para guardar (objectAdmin);
      // exists() pediría storage.buckets.get, que el servidor no tiene.
      await this.gcs!.bucket(this.bucketName!).getFiles({ maxResults: 1, autoPaginate: false });
      return true;
    } catch (e) {
      this.logger.warn(`Almacenamiento no disponible: ${(e as Error).message}`);
      return false;
    }
  }

  /** Elimina un archivo por su key. No falla si no existe. */
  async remove(key: string): Promise<void> {
    if (!key) return;
    try {
      if (this.backend === 'gcs') {
        await this.gcs!.bucket(this.bucketName!).file(key).delete({ ignoreNotFound: true });
      } else {
        const fullPath = path.join(this.uploadsDir, key);
        if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
      }
    } catch (e) {
      this.logger.warn(`No se pudo eliminar ${key}: ${(e as Error).message}`);
    }
  }

  get uploadsDirectory(): string {
    return this.uploadsDir;
  }

  get isLocal(): boolean {
    return this.backend === 'local';
  }
}
