import { v4 as uuidv4 } from "uuid";

/**
 * ID tab ini, dikirim di setiap request sebagai header `X-Client-Id`. Server menyertakannya
 * pada event yang disiarkan, sehingga tab ini bisa mengenali dan melewati event miliknya.
 */
export const clientId = uuidv4();
