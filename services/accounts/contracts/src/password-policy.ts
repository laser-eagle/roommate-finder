/** Registration accepts 15–128 Unicode code points, without trimming or normalization. */
export function validRegistrationPassword(password:string):boolean {
  const length=[...password].length;
  return !/[\uD800-\uDFFF]/u.test(password) && length>=15 && length<=128;
}
