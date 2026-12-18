const { createClient } = require('@supabase/supabase-js');
const { supabase } = require('./config');

const db = createClient(supabase.url, supabase.serviceKey, { auth: { persistSession: false } });

// Returns the data of a Supabase response, or throws its error.
const must = ({ data, error }) => {
  if (error) throw error;
  return data;
};

module.exports = { db, must };
