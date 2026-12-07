"use server";

import { revalidatePath } from "next/cache";

export async function deletePost(id: string) {
  revalidatePath(`/posts/${id}`);
}
