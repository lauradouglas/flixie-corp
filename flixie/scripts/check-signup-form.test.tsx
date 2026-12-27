import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { act } from "react";
import { SessionContext, type Session } from "../src/web/auth";
import AccountGate from "../src/web/AccountGate";
import AuthForm from "../src/web/AuthForm";
import { FlixieApi } from "../src/web/api";
import type { User } from "firebase/auth";
import { account } from "../src/web/models";

const identity = {
  uid: "fictional-signup",
  email: "signup@example.invalid",
} as User;
const member = account(
  { id: "fictional-member", externalId: identity.uid, username: "film_friend" },
  identity.uid,
);
async function setup(initialJoin = true, transport?: typeof fetch, language = 'en-GB', guestCountry?: string) {
  const dom = new JSDOM('<!doctype html><div id="test"></div>', {
    url: "http://localhost/app/join",
  });
  if (guestCountry) dom.window.localStorage.setItem('flixie-cinema-country', guestCountry);
  Object.defineProperty(dom.window.navigator, 'language', { value: language });
  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
    HTMLElement: dom.window.HTMLElement,
    HTMLInputElement: dom.window.HTMLInputElement,
    Event: dom.window.Event,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  const { createRoot } = await import("react-dom/client");
  const root = createRoot(dom.window.document.getElementById("test")!);
  const session: Session = {
    identity: null,
    user: null,
    loading: false,
    error: "",
    local: true,
    api: new FlixieApi(
      "http://localhost:3000",
      () => null,
      transport ?? (async () => {
        throw Error("No real network in component tests");
      }),
    ),
    signIn: async () => {},
    join: async () => {},
    provider: async () => {},
    signOut: async () => {},
    reset: async () => {},
    reloadProfile: async () => {},
  };
  const render = async (authDialogOpen = false) => {
    await act(async () => {
      root.render(
        <SessionContext.Provider value={{ ...session }}>
          <AccountGate
            initialJoin={initialJoin}
            authDialogOpen={authDialogOpen}
            onComplete={() => {}}
          >
            <p>Member home</p>
          </AccountGate>
          {authDialogOpen && <AuthForm initialJoin onComplete={() => {}} />}
        </SessionContext.Provider>,
      );
    });
  };
  await render();
  const input = (id: string) =>
    dom.window.document.getElementById(id) as HTMLInputElement;
  const type = async (id: string, value: string) => {
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        dom.window.HTMLInputElement.prototype,
        "value",
      )!.set!.call(input(id), value);
      input(id).dispatchEvent(new dom.window.Event("input", { bubbles: true }));
    });
  };
  const checks = () => [
    ...dom.window.document.querySelectorAll<HTMLInputElement>(
      "input[type=checkbox]",
    ),
  ];
  const fill = async () => {
    await type("fx-first-name", "Sam the Fan");
    await type("fx-username", "film_friend");
    await type("fx-email", identity.email!);
    await type("fx-password", "FictionalOnly1!");
    await act(async () => {
      checks()[0].click();
      checks()[1].click();
    });
  };
  const submit = async (times = 1) => {
    await act(async () => {
      for (let i = 0; i < times; i++)
        dom.window.document
          .querySelector("form")!
          .dispatchEvent(
            new dom.window.Event("submit", { bubbles: true, cancelable: true }),
          );
    });
  };
  const close = async () => {
    await act(async () => root.unmount());
    dom.window.close();
  };
  return { dom, session, render, input, type, checks, fill, submit, close };
}
function deferred() {
  let resolve!: () => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<void>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}


const countries = [
  { id: 1, abbreviation: 'GB', name: 'United Kingdom' },
  { id: 2, abbreviation: 'CA', name: 'Canada' },
  { id: 3, abbreviation: 'FR', name: 'France' },
];
const netflix = { id: 8, providerName: 'Netflix' };
const reply = (data: unknown) => new Response(JSON.stringify(data));

test('signup suggests the browser region, loads local ranks on demand and saves only shared choices after switching', async () => {
  const paths: string[] = [];
  const late = deferred();
  const t = await setup(true, async (url, init) => {
    const path = new URL(String(url)).pathname;
    paths.push(path);
    assert.equal(new Headers(init?.headers).has('Authorization'), false);
    if (path === '/utils/countries') return reply(countries);
    if (path === '/utils/streaming-providers/1') return reply({
      countryId: 1, region: 'GB', watchProviders: [
        { id: 38, providerName: 'BBC iPlayer', displayPriority: 55 }, netflix,
        { id: 9, providerName: 'Prime Video' }, { id: 10, providerName: 'ITVX' },
        { id: 11, providerName: 'NOW' }, { id: 12, providerName: 'MUBI' },
      ],
    });
    if (path === '/utils/streaming-providers/3') {
      await late.promise;
      return reply({ countryId: 3, region: 'FR', watchProviders: [{ id: 381, providerName: 'Canal+' }] });
    }
    return reply({ countryId: 2, region: 'CA', watchProviders: [{ id: 230, providerName: 'Crave' }, netflix] });
  });
  try {
    const doc = t.dom.window.document;
    const select = doc.querySelector('select')!;
    const choose = async (id: string) => act(async () => {
      select.value = id;
      select.dispatchEvent(new t.dom.window.Event('change', { bubbles: true }));
    });
    let profile: Record<string, unknown> = {};
    t.session.join = async (_, __, data) => { profile = data; };
    await t.render();
    await t.fill();
    assert.equal(select.value, '1');
    assert.deepEqual(paths, ['/utils/countries']);
    const labels = () => [...doc.querySelectorAll('.fx-signup-services label')].map(label => label.textContent);
    const toggle = doc.querySelector<HTMLButtonElement>('.fx-signup-toggle')!;
    await act(async () => toggle.click());
    assert.deepEqual(labels(), ['BBC iPlayer', 'Netflix', 'Prime Video', 'ITVX', 'NOW']);
    await act(async () => [...doc.querySelectorAll('button')].find(b => b.textContent === 'Show all services')!.click());
    assert.equal(labels().at(-1), 'MUBI');
    const rows = doc.querySelectorAll<HTMLInputElement>('.fx-signup-services input');
    await act(async () => rows[0].click());
    await act(async () => rows[1].click());
    await choose('3');
    assert.deepEqual(labels(), []);
    await choose('2');
    await act(async () => late.resolve());
    assert.deepEqual(labels(), ['Crave', 'Netflix']);
    assert.equal(doc.querySelectorAll<HTMLInputElement>('.fx-signup-services input')[1].checked, true);
    const search = doc.querySelector<HTMLInputElement>('input[type=search]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(t.dom.window.HTMLInputElement.prototype, 'value')!.set!.call(search, 'bbc');
      search.dispatchEvent(new t.dom.window.Event('input', { bubbles: true }));
    });
    assert.deepEqual(labels(), []);
    await act(async () => toggle.click());
    await t.submit();
    assert.equal(profile.countryId, 2);
    assert.deepEqual(profile.watchProviderIds, [8]);
    assert.deepEqual(paths, ['/utils/countries', '/utils/streaming-providers/1',
      '/utils/streaming-providers/3', '/utils/streaming-providers/2']);
  } finally { await t.close(); }
});

test('unmatched browser, missing or wrong-market lists and clearing the country never require a service', async () => {
  let attempts = 0;
  const t = await setup(true, async url => {
    if (String(url).endsWith('/countries')) return reply(countries);
    if (++attempts === 1) return reply({ countryId: 2, region: 'CA', watchProviders: [netflix] });
    return reply({ countryId: 1, region: 'GB', watchProviders: [] });
  }, 'en');
  try {
    const doc = t.dom.window.document;
    const select = doc.querySelector('select')!;
    const profiles: Record<string, unknown>[] = [];
    t.session.join = async (_, __, data) => { profiles.push(data); };
    await t.render();
    await t.fill();
    assert.equal(select.value, '');
    assert.equal(doc.querySelector('.fx-signup-toggle'), null);
    await act(async () => {
      select.value = '1';
      select.dispatchEvent(new t.dom.window.Event('change', { bubbles: true }));
    });
    await act(async () => doc.querySelector<HTMLButtonElement>('.fx-signup-toggle')!.click());
    assert.doesNotMatch(doc.body.textContent!, /Netflix/);
    await t.submit();
    assert.equal(profiles[0].countryId, 1);
    assert.equal('watchProviderIds' in profiles[0], false);
    await act(async () => [...doc.querySelectorAll('button')].find(b => b.textContent === 'Try again')!.click());
    assert.match(doc.body.textContent!, /don’t have streaming listings/);
    await act(async () => {
      select.value = '';
      select.dispatchEvent(new t.dom.window.Event('change', { bubbles: true }));
    });
    await t.submit();
    assert.equal('countryId' in profiles[1], false);
    assert.equal('watchProviderIds' in profiles[1], false);
  } finally { await t.close(); }
});

test("email sign-up keeps one filled form and exactly two chosen checkboxes while Firebase and profile creation finish", async () => {
  const t = await setup();
  try {
    await t.fill();
    const form = t.dom.window.document.querySelector("form");
    const first = t.input("fx-first-name");
    assert.equal(first.labels?.[0]?.textContent, "Display name");
    assert.equal(first.autocomplete, "nickname");
    const original = t.checks();
    const pending = deferred();
    let calls = 0;
    t.session.join = async (email, password, data) => {
      calls++;
      assert.equal(email, identity.email);
      assert.equal(password, "FictionalOnly1!");
      assert.equal(data.firstName, "Sam the Fan");
      assert.equal("lastName" in data, false);
      assert.equal(data.username, "film_friend");
      assert.equal(data.communitySharing, false);
      assert.equal(data.termsAccepted, true);
      return pending.promise;
    };
    await t.render();
    await t.submit();
    t.session.identity = identity;
    t.session.loading = true;
    await t.render();
    assert.equal(
      t.dom.window.document.querySelector("form"),
      form,
      "Firebase loading must not unmount the active form",
    );
    assert.equal(t.input("fx-first-name"), first);
    assert.equal(t.input("fx-first-name").value, "Sam the Fan");
    assert.equal(t.input("fx-username").value, "film_friend");
    assert.equal(t.checks().length, 2);
    assert.equal(t.checks()[0], original[0]);
    assert.equal(t.checks()[1], original[1]);
    assert.equal(t.checks()[0].checked, false);
    assert.equal(t.checks()[1].checked, true);
    t.session.loading = false;
    await t.render();
    assert.equal(t.dom.window.document.querySelectorAll("form").length, 1);
    assert.equal(t.checks().length, 2);
    assert.equal(
      t.dom.window.document.querySelector<HTMLButtonElement>(
        "button[type=submit]",
      )!.disabled,
      true,
    );
    assert.equal(calls, 1);
    t.session.user = member;
    await t.render();
    await act(async () => pending.resolve());
    assert.equal(t.dom.window.document.body.textContent, "Member home");
    assert.equal(
      t.dom.window.document.querySelectorAll("input[type=checkbox]").length,
      0,
    );
  } finally {
    await t.close();
  }
});
test("an immediate repeated submit creates one request; a failed signup preserves the draft for one explicit retry", async () => {
  const t = await setup();
  try {
    await t.fill();
    const pending = deferred();
    let calls = 0;
    t.session.join = async () => {
      calls++;
      return pending.promise;
    };
    await t.render();
    await t.submit(2);
    assert.equal(calls, 1);
    t.session.identity = identity;
    t.session.loading = true;
    await t.render();
    t.session.loading = false;
    await t.render();
    await act(async () => pending.reject(Error("Temporary problem")));
    assert.equal(t.input("fx-first-name").value, "Sam the Fan");
    assert.equal(t.input("fx-username").value, "film_friend");
    assert.equal(t.checks().length, 2);
    assert.equal(t.checks()[0].checked, false);
    assert.equal(t.checks()[1].checked, true);
    assert.equal(
      t.dom.window.document.querySelector<HTMLButtonElement>(
        "button[type=submit]",
      )!.disabled,
      false,
    );
    t.session.join = async () => {
      calls++;
    };
    await t.render();
    await t.submit();
    assert.equal(calls, 2);
  } finally {
    await t.close();
  }
});

test("switching to a different account clears the previous profile draft and Terms choice", async () => {
  const t = await setup();
  try {
    await t.fill();
    t.session.identity = identity;
    t.session.signOut = async () => {
      t.session.identity = null;
    };
    await t.render();
    await act(async () => {
      [...t.dom.window.document.querySelectorAll("button")]
        .find((b) => b.textContent === "Use a different account")!
        .click();
    });
    await t.render();
    await act(async () => {
      [...t.dom.window.document.querySelectorAll("button")]
        .find((b) => b.textContent === "New to Flixie? Create an account")!
        .click();
    });
    assert.equal(t.input("fx-first-name").value, "");
    assert.equal(t.input("fx-username").value, "");
    assert.equal(t.input("fx-email").value, "");
    assert.equal(t.input("fx-password").value, "");
    assert.equal(t.checks().length, 2);
    assert.equal(t.checks()[1].checked, false);
  } finally {
    await t.close();
  }
});

test("existing-account email sign-in never flashes registration checkboxes during the profile lookup", async () => {
  const t = await setup(false);
  try {
    await t.type("fx-email", identity.email!);
    await t.type("fx-password", "FictionalOnly1!");
    const pending = deferred();
    t.session.signIn = () => pending.promise;
    await t.render();
    await t.submit();
    t.session.identity = identity;
    t.session.loading = true;
    await t.render();
    assert.equal(t.checks().length, 0);
    assert.equal(t.input("fx-first-name"), null);
    assert.equal(t.dom.window.document.querySelectorAll("form").length, 1);
    t.session.user = member;
    t.session.loading = false;
    await t.render();
    await act(async () => pending.resolve());
    assert.equal(t.dom.window.document.body.textContent, "Member home");
  } finally {
    await t.close();
  }
});

test("a pending login dialog and an auth page never render two signup forms or duplicate checkbox controls", async () => {
  const t = await setup();
  try {
    await t.render(true);
    const document = t.dom.window.document;
    assert.equal(document.querySelectorAll(".fx-auth form").length, 1);
    assert.equal(document.querySelectorAll("input[type=checkbox]").length, 2);
    const ids = [...document.querySelectorAll("[id]")].map(
      (element) => element.id,
    );
    assert.equal(new Set(ids).size, ids.length);
    await t.render(false);
    assert.equal(document.querySelectorAll(".fx-auth form").length, 1);
    assert.equal(document.querySelectorAll("input[type=checkbox]").length, 2);
  } finally {
    await t.close();
  }
});

test('Apple and Google keep one branded waiting screen and restore the form after a closed provider window', async () => {
  for (const provider of ['apple','google'] as const) {
    const t=await setup(false);
    try {
      t.session.local=false;
      const pending=deferred(), calls:string[]=[];
      t.session.provider=name=>{calls.push(name);return pending.promise;};
      await t.render();
      await t.type('fx-email','draft@example.invalid');
      const label=provider==='apple'?'Apple':'Google';
      const button=[...t.dom.window.document.querySelectorAll('button')].find(b=>b.textContent===`Sign in with ${label}`)!;
      await act(async()=>button.click());
      const status=t.dom.window.document.querySelector('[role=status]')!;
      assert(status.textContent?.includes(`Finish signing in with ${label}`));
      assert.equal(status.querySelector('img')?.getAttribute('src'),'/web/flixie-f.png');
      assert.equal(t.dom.window.document.querySelectorAll('form').length,0);
      assert.equal(t.dom.window.document.querySelectorAll('.fx-auth').length,1);
      assert.deepEqual(calls,[provider]);
      await act(async()=>pending.reject(Object.assign(new Error('Closed'),{code:'auth/popup-closed-by-user'})));
      assert.equal(t.dom.window.document.querySelectorAll('form').length,1);
      assert.equal(t.input('fx-email').value,'draft@example.invalid');
      assert(t.dom.window.document.body.textContent?.includes('Sign-in was closed. You can try again.'));
      assert.equal(t.checks().length,0);
      assert.equal(t.dom.window.document.activeElement?.textContent,`Sign in with ${label}`);
    } finally { await t.close(); }
  }
});

test('provider success hands off to the branded profile loading state without flashing signup fields for an existing member', async () => {
  const t=await setup(false);
  try {
    t.session.local=false;
    const pending=deferred();t.session.provider=()=>pending.promise;
    await t.render();
    await act(async()=>[...t.dom.window.document.querySelectorAll('button')].find(b=>b.textContent==='Sign in with Apple')!.click());
    t.session.identity=identity;t.session.loading=true;
    await t.render();
    await act(async()=>pending.resolve());
    assert(t.dom.window.document.body.textContent?.includes('Opening your Flixie account…'));
    assert.equal(t.dom.window.document.querySelectorAll('form').length,0);
    assert.equal(t.checks().length,0);
    t.session.user=member;t.session.loading=false;
    await t.render();
    assert.equal(t.dom.window.document.body.textContent,'Member home');
  } finally { await t.close(); }
});

test('signup prefers the guest’s country, supports overriding it and uses the browser for unavailable countries', async () => {
  const paths: string[] = [];
  const t = await setup(true, async url => {
    const path = new URL(String(url)).pathname;
    paths.push(path);
    if (path === '/utils/countries') return reply(countries);
    return reply({countryId:2, region:'CA', watchProviders:[{id:230,providerName:'Crave'}]});
  }, 'en-GB', 'CA');
  try {
    const doc = t.dom.window.document;
    const select = doc.querySelector('select')!;
    assert.equal(select.value,'2');
    await act(async () => doc.querySelector<HTMLButtonElement>('.fx-signup-toggle')!.click());
    assert.deepEqual(paths, ['/utils/countries','/utils/streaming-providers/2']);
    assert.match(doc.querySelector('.fx-signup-services')!.textContent!, /Crave/);
    await act(async () => {
      select.value='3';
      select.dispatchEvent(new t.dom.window.Event('change',{bubbles:true}));
    });
    let profile: Record<string,unknown> = {};
    t.session.join = async (_, __, data) => { profile = data; };
    await t.render();
    await t.fill();
    await t.submit();
    assert.equal(profile.countryId,3);
  } finally { await t.close(); }
  const fallback = await setup(true, async () => reply(countries), 'en-GB', 'PH');
  try { assert.equal(fallback.dom.window.document.querySelector('select')!.value,'1'); }
  finally { await fallback.close(); }
});
