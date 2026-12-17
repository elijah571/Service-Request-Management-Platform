import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation } from "@tanstack/react-query";
import { usersApi } from "../../api/endpoints/users";
import { queryClient } from "../../app/queryClient";
import { queryKeys } from "../../api/queryKeys";
import { Modal } from "../../components/Modal";
import { TextField } from "../../components/form";
import { Button } from "../../components/Button";
import { Banner } from "../../components/Banner";
import { useToast } from "../../components/Toast";
import { ApiError } from "../../api/client";

const schema = z.object({
  name: z.string().min(1, "Enter a name"),
  email: z.string().email("Enter a valid email"),
  password: z.string().min(8, "At least 8 characters"),
});
type Form = z.infer<typeof schema>;

function generatePassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  return Array.from({ length: 12 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
}

export function AddAgentDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const toast = useToast();
  const { register, handleSubmit, setValue, setError, reset, formState } = useForm<Form>({ resolver: zodResolver(schema) });

  const mut = useMutation({
    mutationFn: (v: Form) => usersApi.createAgent(v),
    onSuccess: () => {
      toast({ message: "Agent added" });
      queryClient.invalidateQueries({ queryKey: queryKeys.staff });
      reset();
      onOpenChange(false);
    },
    onError: (err) => {
      if (err instanceof ApiError && err.code === "EMAIL_TAKEN") setError("email", { message: "This email is already registered." });
    },
  });

  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Add an agent" subtitle="Agents see and work only the requests assigned to them."
      footer={<><Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button><Button loading={mut.isPending} onClick={handleSubmit((v) => mut.mutate(v))}>Add agent</Button></>}>
      <form onSubmit={handleSubmit((v) => mut.mutate(v))} className="space-y-4">
        <TextField label="Full name" error={formState.errors.name?.message} {...register("name")} />
        <TextField label="Email" type="email" error={formState.errors.email?.message} {...register("email")} />
        <TextField label="Temporary password" help="Share it with them securely. They'll be asked to choose their own password when they first sign in."
          labelRight={<button type="button" onClick={() => setValue("password", generatePassword())} className="text-[12.5px] font-medium text-ink underline underline-offset-2">Generate</button>}
          error={formState.errors.password?.message} {...register("password")} />
        <Banner tone="success">
          <span className="inline-flex items-center gap-1.5">Role: Agent. Admin accounts can't be created here.</span>
        </Banner>
      </form>
    </Modal>
  );
}
