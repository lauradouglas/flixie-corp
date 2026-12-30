import { useMemberAction as useAction } from './memberActions';
import { useSession } from './auth';
export function useMemberAction() {
  const { api, user } = useSession(),
    action = useAction();
  function run(task: () => Promise<unknown>, done: () => void) {
    return action.run(async () => {
      await task();
      api.assertIdentity(user!.externalId);
      done();
    });
  }
  return {
    run,
    busy: action.busy,
    problem: action.error ? (
      <p className="fx-form-error" role="alert">
        {action.error}
      </p>
    ) : null,
  };
}
