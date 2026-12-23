import { auth } from "@/lib/auth";
import supabase from "@/lib/supabase";

const ALLOWED_BUCKETS = new Set(["struk-gaji", "pelunasan-pinjaman"]);

export const uploadImage = async (
  image: File,
  imageName: string,
  bucket: string
) => {
  const session = await auth();
  if (!session?.user.id || !session?.user.role) {
    return {
      imageUrl: null,
      error: true,
    };
  }

  if (!ALLOWED_BUCKETS.has(bucket)) {
    return {
      imageUrl: null,
      error: true,
    };
  }

  const { data: uploadData, error: uploadError } = await supabase.storage
    .from(bucket)
    .upload(imageName, image, {
      cacheControl: "3600",
      upsert: true,
    });

  if (uploadData && !uploadError) {
    const { data: imageUrl } = supabase.storage
      .from(bucket)
      .getPublicUrl(imageName);

    return {
      imageUrl: imageUrl.publicUrl,
      error: false,
    };
  }

  console.log("error upload: ", uploadError);
  return {
    imageUrl: null,
    error: true,
  };
};
