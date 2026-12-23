"use client";
import * as z from "zod";
import React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import FormModal from "../form-modal";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  BulkNotifFormSchema,
  SingleNotifFormSchema,
} from "@/lib/schema/schema-notifikasi";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  cekKoneksiWa,
  kirimNotifTunggal,
  notifAnggotaAll,
} from "@/lib/server/action/action-notifikasi";
import { Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

function BulkNotifForm() {
  const [isPending, startTranssition] = React.useTransition();
  const [test, setTest] = React.useState(false);

  const form = useForm<z.infer<typeof BulkNotifFormSchema>>({
    resolver: zodResolver(BulkNotifFormSchema),
    defaultValues: {
      title: "",
      text: "",
    },
    mode: "onChange",
  });

  const onSubmit = (values: z.infer<typeof BulkNotifFormSchema>) => {
    startTranssition(() => {
      notifAnggotaAll(values).then((data) => {
        if (data.ok) {
          form.reset();
          toast.success(data.message);
        } else {
          toast.error(data.message);
        }
      });
    });
  };

  const onTest = async () => {
    setTest(true);
    try {
      const data = await cekKoneksiWa();
      if (data.ok) {
        toast.success(data.message);
      } else {
        toast.error(data.message);
      }
    } catch {
      toast.error("Gagal memeriksa koneksi WhatsApp.");
    } finally {
      setTest(false);
    }
  };

  return (
    <FormModal
      buttonLabel="Kirim Pesan"
      title="Kirim Notifikasi"
      desc="Notifikasi dikirim ke seluruh Anggota Koperasi"
      className="h-fit"
    >
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-4">
            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Title</FormLabel>
                  <FormControl>
                    <Input {...field} type="text" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
          <div className="space-y-4">
            <FormField
              control={form.control}
              name="text"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Pesan</FormLabel>
                  <FormControl>
                    <Textarea
                      {...field}
                      placeholder="Tuliskan pesan yang ingin dikirim"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={isPending} className="w-full">
              {isPending ? "Loading..." : "Kirim"}
            </Button>
          </DialogFooter>
        </form>
      </Form>
      <Button variant="secondary" disabled={test} onClick={onTest}>
        {test ? "Loading..." : "Test"}
      </Button>
    </FormModal>
  );
}

function SingleNotifForm() {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [isPending, startTransition] = React.useTransition();

  const form = useForm<z.infer<typeof SingleNotifFormSchema>>({
    resolver: zodResolver(SingleNotifFormSchema),
    defaultValues: {
      noTelp: "",
      message:
        "Tes koneksi WhatsApp Fonnte dari Koperasi Karyawan Yayasan Al Ghifari.",
    },
    mode: "onChange",
  });

  const onSubmit = (values: z.infer<typeof SingleNotifFormSchema>) => {
    startTransition(() => {
      kirimNotifTunggal(values).then((data) => {
        if (data.ok) {
          toast.success(data.message);
          form.reset({
            noTelp: "",
            message:
              "Tes koneksi WhatsApp Fonnte dari Koperasi Karyawan Yayasan Al Ghifari.",
          });
          setOpen(false);
          router.refresh();
        } else {
          toast.error(data.message);
          router.refresh();
        }
      });
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" className="gap-1.5">
          <Send className="h-4 w-4" />
          <span>Kirim ke No. Tertentu</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="overflow-auto sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Test Kirim ke Nomor Tertentu</DialogTitle>
          <DialogDescription>
            Kirim pesan WhatsApp langsung via Fonnte ke 1 nomor tujuan untuk
            pengujian.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="noTelp"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Nomor WhatsApp</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      type="tel"
                      placeholder="081234567890 atau 6281234567890"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="message"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Pesan</FormLabel>
                  <FormControl>
                    <Textarea
                      {...field}
                      rows={4}
                      placeholder="Tuliskan pesan uji coba"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="submit" disabled={isPending} className="w-full">
                {isPending ? "Mengirim..." : "Kirim Sekarang"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export { BulkNotifForm, SingleNotifForm };
