-- A missing override inherits the lemma's default gender.
ALTER TABLE "Definition" ADD COLUMN "genderOverride" "Gender";
