import { randomUUID } from 'node:crypto';
import { InstagramProvider } from './instagram.provider';
import { AutomationWebhookRequest } from './social.integrations.interface';
import { DashboardFunction } from '../dashboard.function.decorator';
import { Integration } from '@prisma/client';

const graph = 'https://graph.facebook.com/v27.0';
type Account = { id: string; username: string };
type Accounts = {
  data: Account[];
  paging?: { next?: string; cursors?: { after?: string } };
};

// Unified Login uses a business system user token for all selected IG
// accounts. No Facebook Page token or 60-day Instagram refresh is involved.
// https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login/get-started
export class InstagramUnifiedProvider extends InstagramProvider {
  override identifier = 'instagram-standalone';
  override name = 'Instagram (Unified Login)';
  override toolTip = 'Select the professional Instagram accounts to connect';
  override scopes = ['instagram_basic', 'instagram_content_publish'];
  override optionalScopes = [
    'instagram_manage_insights',
    'instagram_manage_comments',
  ];

  override async generateAuthUrl() {
    const state = randomUUID();
    const {
      INSTAGRAM_APP_ID,
      INSTAGRAM_APP_SECRET,
      INSTAGRAM_CONFIG_ID,
      FRONTEND_URL,
    } = process.env;
    if (
      !INSTAGRAM_APP_ID ||
      !INSTAGRAM_APP_SECRET ||
      !INSTAGRAM_CONFIG_ID ||
      !FRONTEND_URL?.startsWith('https://')
    ) {
      throw new Error(
        'Configure Meta credentials, Instagram configuration ID and HTTPS frontend URL'
      );
    }
    const url = new URL('https://www.facebook.com/dialog/oauth');
    url.search = new URLSearchParams({
      client_id: INSTAGRAM_APP_ID,
      config_id: INSTAGRAM_CONFIG_ID,
      redirect_uri:
        FRONTEND_URL.replace(/\/$/, '') +
        '/integrations/social/instagram-standalone',
      response_type: 'code',
      prompt: 'login',
      state,
    }).toString();
    return { url: url.toString(), state, codeVerifier: randomUUID() };
  }

  // Never propagate a request URL or a raw Graph response to the logs.
  private async graphRequest<T>(
    path: string,
    query: URLSearchParams,
    token?: string
  ): Promise<T> {
    const response = await fetch(graph + path + '?' + query, {
      headers: token ? { Authorization: 'Bearer ' + token } : {},
      redirect: 'error',
      signal: AbortSignal.timeout(30000),
    }).catch(() => {
      throw new Error('Instagram Graph request failed');
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result || result.error) {
      const code = Number.isInteger(result?.error?.code) ? result.error.code : 'unknown';
      const subcode = Number.isInteger(result?.error?.error_subcode)
        ? result.error.error_subcode
        : 'unknown';
      throw new Error(
        'Instagram Graph request failed (HTTP ' + response.status + ', code ' + code + ', subcode ' + subcode + ')'
      );
    }
    return result;
  }

  override async authenticate(params: {
    code: string;
    codeVerifier: string;
    refresh: string;
  }) {
    const result = await this.graphRequest<{
      access_token: string;
      expires_in?: number;
    }>(
      '/oauth/access_token',
      new URLSearchParams({
        client_id: process.env.INSTAGRAM_APP_ID!,
        client_secret: process.env.INSTAGRAM_APP_SECRET!,
        redirect_uri: process.env.FRONTEND_URL!.replace(/\/$/, '') +
          '/integrations/social/instagram-standalone',
        code: params.code,
      })
    );
    if (!result.access_token) throw new Error('Missing Instagram access token');
    // The two-step picker replaces this temporary ID with the selected
    // account ID. Never overwrite a real account before selection.
    return {
      id: 'ig-login-' + randomUUID(),
      name: 'Instagram',
      username: '',
      picture: '',
      accessToken: result.access_token,
      refreshToken: '',
      expiresIn: result.expires_in || 0,
      scopes: [] as string[],
    };
  }

  @DashboardFunction()
  override async pages(token: string) {
    const accounts = new Map<string, Account>();
    const query = new URLSearchParams({ fields: 'id,username', limit: '100' });
    const seen = new Set<string>();
    while (true) {
      const result = await this.graphRequest<Accounts>(
        '/me/assigned_instagram_accounts',
        query,
        token
      );
      for (const account of result.data) {
        if (/^\d+$/.test(account.id)) accounts.set(account.id, account);
      }
      const after = result.paging?.cursors?.after;
      if (!result.paging?.next || !after || seen.has(after)) break;
      seen.add(after);
      query.set('after', after);
    }
    if (!accounts.size)
      throw new Error(
        'Share at least one professional Instagram account with Postiz'
      );
    return Array.from(accounts.values(), ({ id, username }) => ({
      id,
      pageId: id,
      name: username || id,
      picture: { data: { url: '' } },
      disabledReason: undefined,
    }));
  }

  override async fetchPageInformation(
    token: string,
    data: { id: string; pageId: string }
  ) {
    // Do not accept an arbitrary Graph node supplied by the browser.
    const account = (await this.pages(token)).find(
      (item) => item.id === data.id
    );
    if (!account)
      throw new Error('Select an Instagram account shared with this login');
    const profile = await this.graphRequest<
      Account & { name?: string; profile_picture_url?: string }
    >(
      '/' + account.id,
      new URLSearchParams({ fields: 'id,username,name,profile_picture_url' }),
      token
    );
    if (profile.id !== account.id)
      throw new Error('Instagram account mismatch');
    return {
      id: account.id,
      username: profile.username || account.name,
      name: profile.name || profile.username || account.name,
      picture: profile.profile_picture_url || '',
      access_token: token,
    };
  }

  override async automationVerification(request: AutomationWebhookRequest) {
    return super.automationVerification(
      request,
      process.env.INSTAGRAM_APP_SECRET
    );
  }

  override async subscribeToAutomations(integration: Integration) {
    if (!/^\d+$/.test(integration.internalId))
      throw new Error('Invalid Instagram account');
    const response = await fetch(
      graph + '/' + integration.internalId + '/subscribed_apps',
      {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + integration.token },
        body: new URLSearchParams({ subscribed_fields: 'comments,messages' }),
        redirect: 'error',
        signal: AbortSignal.timeout(30000),
      }
    );
    if (!response.ok) throw new Error('Could not subscribe Instagram account');
  }
}
