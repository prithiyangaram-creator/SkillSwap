import { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Search, X, Loader2 } from 'lucide-react';
import { supabase } from '../lib/supabase';

type SearchResult = {
  id: string;
  type: 'category' | 'skill' | 'service';
  title: string;
  subtitle?: string;
};

export default function BrowseSearch() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const initialQuery = searchParams.get('q') || '';
  
  const [query, setQuery] = useState(initialQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQuery);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Debounce query
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query);
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  // Fetch results when debounced query changes
  useEffect(() => {
    const fetchResults = async () => {
      if (!debouncedQuery.trim()) {
        setResults([]);
        setLoading(false);
        return;
      }

      setLoading(true);
      try {
        const searchTerm = `%${debouncedQuery}%`;
        
        // Parallel fetch for categories, skills, and services
        const [categoriesRes, skillsRes, servicesRes] = await Promise.all([
          supabase.from('categories').select('id, name').ilike('name', searchTerm).limit(3),
          supabase.from('skills').select('id, name').ilike('name', searchTerm).limit(3),
          supabase.from('services').select('id, title, description').or(`title.ilike.${searchTerm},description.ilike.${searchTerm}`).limit(5)
        ]);

        const formattedResults: SearchResult[] = [];
        
        if (categoriesRes.data) {
          formattedResults.push(...categoriesRes.data.map(c => ({
            id: c.id,
            type: 'category' as const,
            title: c.name
          })));
        }
        
        if (skillsRes.data) {
          formattedResults.push(...skillsRes.data.map(s => ({
            id: s.id,
            type: 'skill' as const,
            title: s.name
          })));
        }
        
        if (servicesRes.data) {
          formattedResults.push(...servicesRes.data.map(s => ({
            id: s.id,
            type: 'service' as const,
            title: s.title,
            subtitle: s.description?.substring(0, 50) + (s.description?.length > 50 ? '...' : '')
          })));
        }

        setResults(formattedResults);
      } catch (err) {
        console.error("Error searching", err);
      } finally {
        setLoading(false);
      }
    };

    fetchResults();
  }, [debouncedQuery]);

  // Sync internal state if URL params change externally (e.g. clicking clear filter elsewhere)
  useEffect(() => {
    const currentQ = searchParams.get('q') || '';
    if (currentQ !== query && !showDropdown) {
      setQuery(currentQ);
    }
  }, [searchParams]);

  const handleClear = () => {
    setQuery('');
    setDebouncedQuery('');
    setResults([]);
    const params = new URLSearchParams(searchParams);
    params.delete('q');
    setSearchParams(params);
    setShowDropdown(false);
  };

  const handleResultClick = (result: SearchResult) => {
    setShowDropdown(false);
    
    if (result.type === 'category') {
      const params = new URLSearchParams(searchParams);
      params.set('category', result.id);
      params.delete('q');
      setSearchParams(params);
      setQuery('');
    } else if (result.type === 'skill') {
      // Set 'q' param to filter services list by skill name text match
      const params = new URLSearchParams(searchParams);
      params.set('q', result.title);
      params.delete('category');
      setSearchParams(params);
      setQuery(result.title);
    } else if (result.type === 'service') {
      navigate(`/service/${result.id}`);
    }
  };

  const categories = results.filter(r => r.type === 'category');
  const skills = results.filter(r => r.type === 'skill');
  const services = results.filter(r => r.type === 'service');

  return (
    <div className="w-full max-w-2xl mx-auto mb-8 relative z-20" ref={dropdownRef}>
      <div className="relative flex items-center w-full">
        <div className="absolute left-4 text-muted-foreground">
          <Search className="w-5 h-5" />
        </div>
        <input
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setShowDropdown(true);
          }}
          onFocus={() => setShowDropdown(true)}
          placeholder="Search for skills, categories, or services..."
          className="w-full pl-12 pr-12 py-4 bg-card border border-border rounded-2xl shadow-sm focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-foreground text-lg placeholder:text-muted-foreground/60"
        />
        {query && (
          <button
            onClick={handleClear}
            className="absolute right-4 p-1 text-muted-foreground hover:text-foreground transition-colors rounded-full hover:bg-muted"
            aria-label="Clear search"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Dropdown */}
      {showDropdown && debouncedQuery.trim() !== '' && (
        <div className="absolute top-full left-0 right-0 mt-2 bg-card border border-border rounded-xl shadow-xl overflow-hidden max-h-[70vh] overflow-y-auto animate-fade-in">
          {loading ? (
            <div className="p-8 flex flex-col items-center justify-center text-muted-foreground gap-3">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
              <p>Searching for "{debouncedQuery}"...</p>
            </div>
          ) : results.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-muted-foreground mb-4">No results for "{debouncedQuery}"</p>
              <button 
                onClick={() => {
                  setSearchParams({});
                  setQuery('');
                  setShowDropdown(false);
                }}
                className="text-primary font-medium hover:underline inline-flex items-center gap-1"
              >
                Try browsing categories instead
              </button>
            </div>
          ) : (
            <div className="py-2">
              {categories.length > 0 && (
                <div className="mb-2">
                  <h3 className="px-4 py-2 text-xs font-bold text-muted-foreground uppercase tracking-wider bg-muted/30">Categories</h3>
                  {categories.map(cat => (
                    <button
                      key={cat.id}
                      onClick={() => handleResultClick(cat)}
                      className="w-full text-left px-4 py-3 hover:bg-muted transition-colors flex items-center gap-3"
                    >
                      <Search className="w-4 h-4 text-primary" />
                      <span className="font-medium">{cat.title}</span>
                    </button>
                  ))}
                </div>
              )}
              
              {skills.length > 0 && (
                <div className="mb-2">
                  <h3 className="px-4 py-2 text-xs font-bold text-muted-foreground uppercase tracking-wider bg-muted/30">Skills</h3>
                  {skills.map(skill => (
                    <button
                      key={skill.id}
                      onClick={() => handleResultClick(skill)}
                      className="w-full text-left px-4 py-3 hover:bg-muted transition-colors flex items-center gap-3"
                    >
                      <Search className="w-4 h-4 text-secondary" />
                      <span className="font-medium">{skill.title}</span>
                    </button>
                  ))}
                </div>
              )}
              
              {services.length > 0 && (
                <div>
                  <h3 className="px-4 py-2 text-xs font-bold text-muted-foreground uppercase tracking-wider bg-muted/30">Services</h3>
                  {services.map(service => (
                    <button
                      key={service.id}
                      onClick={() => handleResultClick(service)}
                      className="w-full text-left px-4 py-3 hover:bg-muted transition-colors"
                    >
                      <div className="font-medium text-foreground">{service.title}</div>
                      {service.subtitle && (
                        <div className="text-sm text-muted-foreground truncate mt-0.5">{service.subtitle}</div>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
