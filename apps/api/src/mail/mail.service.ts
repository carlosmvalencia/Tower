import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, Transporter } from 'nodemailer';

/**
 * Correo saliente por SMTP (Google Workspace). Queda apagado mientras no
 * existan SMTP_USER y SMTP_PASS (contraseña de aplicación del buzón).
 */
@Injectable()
export class MailService {
  private readonly transport?: Transporter;
  private readonly from: string;
  private readonly webUrl: string;

  constructor(config: ConfigService) {
    const user = config.get<string>('SMTP_USER');
    const pass = config.get<string>('SMTP_PASS');
    this.from = `Tower <${user}>`;
    this.webUrl = config.get<string>('WEB_URL', 'https://tower.all-logistics.co');
    if (user && pass) {
      this.transport = createTransport({
        host: config.get<string>('SMTP_HOST', 'smtp.gmail.com'),
        port: 465,
        secure: true,
        // Google muestra la contraseña de aplicación en grupos de cuatro.
        auth: { user, pass: pass.replace(/\s/g, '') },
        connectionTimeout: 10_000,
        socketTimeout: 15_000,
      });
    }
  }

  get enabled(): boolean {
    return !!this.transport;
  }

  async sendPasswordReset(user: { email: string; fullName: string }, token: string, minutes: number): Promise<void> {
    // Va después de # para que el código no llegue a registros de servidores.
    const link = `${this.webUrl}/reset-password#token=${token}`;
    const name = escapeHtml(user.fullName);
    await this.transport!.sendMail({
      from: this.from,
      to: user.email,
      subject: 'Cambia tu contraseña de Tower',
      text:
        `Hola, ${user.fullName}:\n\n` +
        `Recibimos una solicitud para cambiar tu contraseña de Tower. Abre este enlace:\n\n${link}\n\n` +
        `Vence en ${minutes} minutos y sirve una sola vez. Si no lo pediste, ignora este correo: tu contraseña sigue igual.`,
      html:
        `<p>Hola, ${name}:</p>` +
        `<p>Recibimos una solicitud para cambiar tu contraseña de Tower.</p>` +
        `<p><a href="${link}" style="display:inline-block;background:#0d9488;color:#fff;padding:12px 20px;border-radius:6px;text-decoration:none;font-weight:600">Cambiar mi contraseña</a></p>` +
        `<p>El enlace vence en ${minutes} minutos y sirve una sola vez. Si no lo pediste, ignora este correo: tu contraseña sigue igual.</p>`,
    });
  }
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
