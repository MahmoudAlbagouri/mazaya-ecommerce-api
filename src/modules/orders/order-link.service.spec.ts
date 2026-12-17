import { ConfigService } from '@nestjs/config';
import { OrderLinkService } from './order-link.service';

const service = (secret: string) =>
  new OrderLinkService({
    getOrThrow: () => ({ orderLinkSecret: secret }),
  } as unknown as ConfigService);

describe('OrderLinkService', () => {
  const links = service('secret-one-secret-one');
  const id = '3b241101-e2bb-4255-8caf-4136c566a962';

  it('accepts its own token, every time', () => {
    expect(links.verify(id, links.sign(id))).toBe(true);
    expect(links.sign(id)).toBe(links.sign(id));
  });

  it('rejects the token of another order', () => {
    expect(links.verify(id, links.sign(id.replace('3b', '4b')))).toBe(false);
  });

  it('rejects a token signed with another secret', () => {
    expect(links.verify(id, service('secret-two-secret-two').sign(id))).toBe(
      false,
    );
  });

  it.each(['', 'x', '!!!', 'a'.repeat(100)])('rejects "%s"', (token) => {
    expect(links.verify(id, token)).toBe(false);
  });
});
