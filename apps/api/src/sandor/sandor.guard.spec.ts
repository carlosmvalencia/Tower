import { ExecutionContext } from '@nestjs/common';
import { SandorGuard } from './sandor.guard';

const ACCOUNT = 'sandor-api@x.iam.gserviceaccount.com';

function call(payload: object | Error, token: string | undefined = 't', env: Record<string, string> = { SANDOR_SERVICE_ACCOUNT: ACCOUNT, SANDOR_AUDIENCE: 'https://tower' }) {
  const guard = new SandorGuard({ get: (k: string) => env[k] } as never);
  const verify = jest.fn(async () => {
    if (payload instanceof Error) throw payload;
    return { getPayload: () => payload };
  });
  (guard as unknown as { client: object }).client = { verifyIdToken: verify };
  const context = { switchToHttp: () => ({ getRequest: () => ({ header: () => token }) }) } as unknown as ExecutionContext;
  return { verify, result: guard.canActivate(context) };
}

describe('identidad de Sandor', () => {
  it('acepta a la cuenta de servicio y exige que el token sea para Tower', async () => {
    const { verify, result } = call({ email: ACCOUNT, email_verified: true });
    await expect(result).resolves.toBe(true);
    expect(verify).toHaveBeenCalledWith({ idToken: 't', audience: 'https://tower' });
  });

  it.each([
    ['otra cuenta de Google', { email: 'alguien@gmail.com', email_verified: true }],
    ['correo sin verificar', { email: ACCOUNT, email_verified: false }],
    ['firma inválida o vencido', new Error('expired')],
  ])('rechaza: %s', async (_n, payload) => {
    await expect(call(payload).result).rejects.toThrow('Unauthorized');
  });

  it('sin token o sin configurar, no pasa nadie', async () => {
    const ok = { email: ACCOUNT, email_verified: true };
    await expect(call(ok, '').result).rejects.toThrow('Unauthorized');
    await expect(call(ok, 't', {}).result).rejects.toThrow('Unauthorized');
  });
});
